from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user, require_manager
from ..errors import NotFoundError
from ..models import Customer, OrderStatus, SalesOrder, User
from ..schemas import DecisionRequest, OrderCreate, OrderOut, OrderPage, RejectionRequest
from ..services import orders as order_service

router = APIRouter(prefix="/orders", tags=["orders"])


def _status_counts(db: Session) -> dict[str, int]:
    rows = db.execute(select(SalesOrder.status, func.count()).group_by(SalesOrder.status)).all()
    counts = {status.value: 0 for status in OrderStatus}
    for status, count in rows:
        counts[status.value] = count
    return counts


@router.get("", response_model=OrderPage)
def list_orders(
    status: OrderStatus | None = None,
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> OrderPage:
    stmt = select(SalesOrder).join(Customer, SalesOrder.customer_id == Customer.id)
    if status:
        stmt = stmt.where(SalesOrder.status == status)
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(SalesOrder.reference).like(term),
                func.lower(Customer.name).like(term),
                func.lower(func.coalesce(Customer.company, "")).like(term),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = db.scalars(stmt.order_by(SalesOrder.created_at.desc(), SalesOrder.id.desc()).offset(offset).limit(limit)).all()
    return OrderPage(
        items=[OrderOut.model_validate(order) for order in items],
        total=total,
        counts=_status_counts(db),
    )


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> OrderOut:
    order = db.get(SalesOrder, order_id)
    if order is None:
        raise NotFoundError("That order does not exist.")
    return OrderOut.model_validate(order)


@router.post("", response_model=OrderOut, status_code=201)
def create_order(payload: OrderCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> OrderOut:
    order = order_service.create_order(db, payload, user)
    return OrderOut.model_validate(order)


@router.post("/{order_id}/approve", response_model=OrderOut)
def approve_order(
    order_id: int,
    payload: DecisionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_manager),
) -> OrderOut:
    return OrderOut.model_validate(order_service.approve_order(db, order_id, user, payload.note))


@router.post("/{order_id}/reject", response_model=OrderOut)
def reject_order(
    order_id: int,
    payload: RejectionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_manager),
) -> OrderOut:
    return OrderOut.model_validate(order_service.reject_order(db, order_id, user, payload.reason))


@router.post("/{order_id}/cancel", response_model=OrderOut)
def cancel_order(
    order_id: int,
    payload: DecisionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> OrderOut:
    return OrderOut.model_validate(order_service.cancel_order(db, order_id, user, payload.note))
