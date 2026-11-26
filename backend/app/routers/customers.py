from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user, require_manager
from ..errors import NotFoundError
from ..models import Customer, User
from ..schemas import CustomerInput, CustomerOut, CustomerPage, CustomerUpdate

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("", response_model=CustomerPage)
def list_customers(
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> CustomerPage:
    stmt = select(Customer)
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Customer.name).like(term),
                func.lower(Customer.email).like(term),
                func.lower(func.coalesce(Customer.company, "")).like(term),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = db.scalars(stmt.order_by(Customer.name).offset(offset).limit(limit)).all()
    return CustomerPage(items=[CustomerOut.model_validate(c) for c in items], total=total)


@router.post("", response_model=CustomerOut, status_code=201)
def create_customer(
    payload: CustomerInput,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> CustomerOut:
    customer = Customer(**payload.model_dump())
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return CustomerOut.model_validate(customer)


@router.patch("/{customer_id}", response_model=CustomerOut)
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> CustomerOut:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise NotFoundError("That customer does not exist.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(customer, field, value)
    db.commit()
    db.refresh(customer)
    return CustomerOut.model_validate(customer)
