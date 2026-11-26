"""Sales order lifecycle: validation, stock allocation, and the approval gate.

Rules
-----
* Every product line is priced from the catalogue, never from the client.
* Stock is checked (and reserved with ``SELECT ... FOR UPDATE``) when the order
  is created; it is *deducted* only when the order is confirmed.
* Orders at or above the configured threshold wait in ``pending_approval``.
* Approval re-checks stock under a row lock, deducts it and confirms the order
  in one transaction; rejection leaves inventory untouched.
"""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..errors import ConflictError, NotFoundError, PermissionDenied, ValidationError
from ..models import (
    AppSetting,
    Customer,
    MovementKind,
    OrderStatus,
    Product,
    Role,
    SalesOrder,
    SalesOrderItem,
    StockMovement,
    User,
    utcnow,
)
from ..schemas import OrderCreate
from . import notifications

CENT = Decimal("0.01")


def quantise(value: Decimal | float | int) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def get_settings_row(db: Session) -> AppSetting:
    setting = db.get(AppSetting, 1)
    if setting is None:
        from ..config import settings

        setting = AppSetting(
            id=1,
            company_name="Northwind Home Goods",
            approval_threshold=quantise(settings.approval_threshold),
            manager_email=settings.manager_email,
        )
        db.add(setting)
        db.flush()
    return setting


def _lock_products(db: Session, product_ids: list[int]) -> dict[int, Product]:
    rows = db.scalars(select(Product).where(Product.id.in_(product_ids)).with_for_update()).all()
    return {product.id: product for product in rows}


def _load_order(db: Session, order_id: int) -> SalesOrder:
    order = db.scalars(select(SalesOrder).where(SalesOrder.id == order_id).with_for_update()).first()
    if order is None:
        raise NotFoundError("That order does not exist.")
    return order


def _insufficient_stock(product: Product, quantity: int) -> dict:
    return {
        "product_id": product.id,
        "sku": product.sku,
        "name": product.name,
        "requested": quantity,
        "available": product.stock_quantity,
    }


def _deduct_stock(db: Session, order: SalesOrder, products: dict[int, Product], user: User) -> None:
    for item in order.items:
        product = products[item.product_id]
        if product.stock_quantity < item.quantity:
            raise ConflictError(
                "Stock changed while the order was being processed.",
                details=[_insufficient_stock(product, item.quantity)],
            )
        product.stock_quantity -= item.quantity
        db.add(
            StockMovement(
                product_id=product.id,
                order_id=order.id,
                kind=MovementKind.order,
                quantity=-item.quantity,
                reason=f"Order {order.reference} confirmed",
                created_by_id=user.id,
            )
        )


def _release_stock(db: Session, order: SalesOrder, product_ids: list[int], user: User) -> None:
    products = _lock_products(db, product_ids)
    for item in order.items:
        product = products.get(item.product_id)
        if product is None:
            continue
        product.stock_quantity += item.quantity
        db.add(
            StockMovement(
                product_id=product.id,
                order_id=order.id,
                kind=MovementKind.release,
                quantity=item.quantity,
                reason=f"Order {order.reference} cancelled",
                created_by_id=user.id,
            )
        )


def create_order(db: Session, payload: OrderCreate, user: User) -> SalesOrder:
    customer = db.get(Customer, payload.customer_id)
    if customer is None or not customer.is_active:
        raise ValidationError("Choose an active customer for this order.")

    seen: set[int] = set()
    for line in payload.items:
        if line.product_id in seen:
            raise ValidationError("Each product can only appear once on an order.")
        seen.add(line.product_id)

    products = _lock_products(db, list(seen))
    if len(products) != len(seen):
        missing = sorted(seen - products.keys())
        raise ValidationError(
            "Some products no longer exist.",
            details=[{"product_id": product_id} for product_id in missing],
        )

    problems: list[dict] = []
    items: list[SalesOrderItem] = []
    subtotal = Decimal("0.00")

    for line in payload.items:
        product = products[line.product_id]
        if not product.is_active:
            raise ValidationError(f"{product.name} is no longer available for sale.")
        if product.stock_quantity < line.quantity:
            problems.append(_insufficient_stock(product, line.quantity))
            continue
        unit_price = quantise(product.unit_price)
        line_total = quantise(unit_price * line.quantity)
        subtotal += line_total
        items.append(
            SalesOrderItem(
                product_id=product.id,
                sku=product.sku,
                name=product.name,
                quantity=line.quantity,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    if problems:
        raise ConflictError("Not enough stock to fulfil this order.", details=problems)

    setting = get_settings_row(db)
    threshold = quantise(setting.approval_threshold)
    total = quantise(subtotal)
    requires_approval = total >= threshold

    order = SalesOrder(
        reference="pending",
        customer_id=customer.id,
        created_by_id=user.id,
        status=OrderStatus.pending_approval if requires_approval else OrderStatus.confirmed,
        subtotal=total,
        total=total,
        requires_approval=requires_approval,
        approval_threshold=threshold,
        decision_note=payload.note,
        items=items,
    )
    db.add(order)
    db.flush()
    order.reference = f"SO-{order.id:05d}"

    if not requires_approval:
        order.confirmed_at = utcnow()
        _deduct_stock(db, order, products, user)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError("The order could not be saved. Please try again.") from None

    db.refresh(order)
    # Notifications run after the commit so a mail failure cannot roll back sales data.
    if requires_approval:
        notifications.notify_approval_required(db, order, setting)
    else:
        notifications.notify_decision(db, order, approved=True)
    return order


def approve_order(db: Session, order_id: int, user: User, note: str | None) -> SalesOrder:
    if user.role not in {Role.manager, Role.admin}:
        raise PermissionDenied("Only a manager can approve orders.")

    order = _load_order(db, order_id)
    if order.status is not OrderStatus.pending_approval:
        raise ConflictError(f"{order.reference} is {order.status.value.replace('_', ' ')} and cannot be approved.")

    products = _lock_products(db, [item.product_id for item in order.items])
    order.approved_by_id = user.id
    order.approved_at = utcnow()
    order.decision_note = note or order.decision_note
    order.status = OrderStatus.confirmed
    order.confirmed_at = order.approved_at
    _deduct_stock(db, order, products, user)

    db.commit()
    db.refresh(order)
    notifications.notify_decision(db, order, approved=True)
    return order


def reject_order(db: Session, order_id: int, user: User, reason: str) -> SalesOrder:
    if user.role not in {Role.manager, Role.admin}:
        raise PermissionDenied("Only a manager can reject orders.")

    order = _load_order(db, order_id)
    if order.status is not OrderStatus.pending_approval:
        raise ConflictError(f"{order.reference} is {order.status.value.replace('_', ' ')} and cannot be rejected.")

    order.status = OrderStatus.rejected
    order.approved_by_id = user.id
    order.approved_at = utcnow()
    order.decision_note = reason
    db.commit()
    db.refresh(order)
    notifications.notify_decision(db, order, approved=False)
    return order


def cancel_order(db: Session, order_id: int, user: User, reason: str | None) -> SalesOrder:
    order = _load_order(db, order_id)
    if user.role not in {Role.manager, Role.admin} and order.created_by_id != user.id:
        raise PermissionDenied("You can only cancel your own orders.")
    if order.status in {OrderStatus.rejected, OrderStatus.cancelled}:
        raise ConflictError(f"{order.reference} is already closed.")

    if order.status is OrderStatus.confirmed:
        _release_stock(db, order, [item.product_id for item in order.items], user)

    order.status = OrderStatus.cancelled
    if reason:
        order.decision_note = reason
    db.commit()
    db.refresh(order)
    return order

