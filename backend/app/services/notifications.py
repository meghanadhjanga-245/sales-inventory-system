"""Order notifications: approval requests, decisions and confirmations."""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import AppSetting, OrderStatus, Role, SalesOrder, User
from .mailer import send_email


def money(amount: Decimal | float | int) -> str:
    return f"${Decimal(amount):,.2f}"


def _order_lines(order: SalesOrder) -> str:
    lines = [f"  {item.quantity} x {item.name} ({item.sku}) @ {money(item.unit_price)} = {money(item.line_total)}" for item in order.items]
    return "\n".join(lines)


def manager_recipients(db: Session, setting: AppSetting | None) -> list[str]:
    addresses = {
        email.lower()
        for email in db.scalars(
            select(User.email).where(User.is_active.is_(True), User.role.in_([Role.manager, Role.admin]))
        )
    }
    if setting and setting.manager_email:
        addresses.add(setting.manager_email.lower())
    return sorted(addresses)


def notify_approval_required(db: Session, order: SalesOrder, setting: AppSetting) -> None:
    subject = f"Approval required: {order.reference} — {money(order.total)}"
    body = (
        f"Hello,\n\n"
        f"{order.created_by.name} raised {order.reference} for {order.customer.name}, "
        f"which needs manager approval because it is at or above the "
        f"{money(order.approval_threshold)} threshold.\n\n"
        f"Customer: {order.customer.name}"
        + (f" ({order.customer.company})" if order.customer.company else "")
        + f"\nOrder total: {money(order.total)}\n\n"
        f"Items\n{_order_lines(order)}\n\n"
        f"Approve or reject it in the Orders app under Approvals.\n\n"
        f"— Northwind Sales & Inventory"
    )
    for recipient in manager_recipients(db, setting):
        send_email(
            db,
            to_email=recipient,
            subject=subject,
            body=body,
            category="approval_request",
            order_id=order.id,
        )


def notify_decision(db: Session, order: SalesOrder, *, approved: bool) -> None:
    decision = "approved" if approved else "rejected"
    actor = order.approved_by.name if order.approved_by else "a manager"
    note = f"\nNote: {order.decision_note}\n" if order.decision_note else ""

    for recipient in {order.created_by.email.lower(): order.created_by.email}.values():
        send_email(
            db,
            to_email=recipient,
            subject=f"Order {order.reference} was {decision}",
            body=(
                f"Hello {order.created_by.name},\n\n"
                f"{actor} {decision} {order.reference} for {order.customer.name} "
                f"({money(order.total)}).{note}\n"
                + (
                    "Stock has been allocated and the order is confirmed.\n"
                    if approved
                    else "The order is closed. You can raise a revised order if the customer still needs it.\n"
                )
                + "\n— Northwind Sales & Inventory"
            ),
            category=f"order_{decision}",
            order_id=order.id,
        )

    if order.status is OrderStatus.confirmed:
        send_email(
            db,
            to_email=order.customer.email,
            subject=f"Your order {order.reference} is confirmed",
            body=(
                f"Hello {order.customer.name},\n\n"
                f"We have confirmed {order.reference} for {money(order.total)}.\n\n"
                f"Items\n{_order_lines(order)}\n\n"
                f"Thank you for your order.\n\n— Northwind Home Goods"
            ),
            category="order_confirmation",
            order_id=order.id,
        )
