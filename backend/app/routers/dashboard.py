"""Dashboard aggregates. Aggregation runs in Python so the same code works on
MySQL and on the SQLite development database."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user
from ..models import OrderStatus, Product, SalesOrder, SalesOrderItem, User
from ..schemas import DashboardSummary, OrderOut, ProductOut, TopProduct, TrendPoint

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

TREND_DAYS = 14


@router.get("/summary", response_model=DashboardSummary)
def summary(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> DashboardSummary:
    now = datetime.now(timezone.utc)
    since_30 = now - timedelta(days=30)
    trend_start = (now - timedelta(days=TREND_DAYS - 1)).replace(hour=0, minute=0, second=0, microsecond=0)

    confirmed = db.scalars(select(SalesOrder).where(SalesOrder.status == OrderStatus.confirmed)).all()
    revenue = sum((order.total for order in confirmed), Decimal("0.00"))
    revenue_30d = sum((order.total for order in confirmed if _aware(order.created_at) >= since_30), Decimal("0.00"))

    counts = {status.value: 0 for status in OrderStatus}
    for status, count in db.execute(select(SalesOrder.status, func.count()).group_by(SalesOrder.status)).all():
        counts[status.value] = count

    recent = db.scalars(select(SalesOrder).order_by(SalesOrder.created_at.desc(), SalesOrder.id.desc()).limit(6)).all()

    low_stock = db.scalars(
        select(Product)
        .where(Product.is_active.is_(True), Product.stock_quantity <= Product.reorder_level)
        .order_by((Product.stock_quantity - Product.reorder_level))
        .limit(8)
    ).all()

    inventory_value = db.scalar(
        select(func.coalesce(func.sum(Product.stock_quantity * Product.cost_price), 0)).where(Product.is_active.is_(True))
    ) or Decimal("0.00")

    trend_buckets: dict[str, dict[str, float]] = defaultdict(lambda: {"revenue": 0.0, "orders": 0})
    for index in range(TREND_DAYS):
        key = (trend_start + timedelta(days=index)).date().isoformat()
        trend_buckets[key]
    for order in confirmed:
        created = _aware(order.created_at)
        if created < trend_start:
            continue
        key = created.date().isoformat()
        if key in trend_buckets:
            trend_buckets[key]["revenue"] += float(order.total)
            trend_buckets[key]["orders"] += 1

    top_rows = db.execute(
        select(
            SalesOrderItem.product_id,
            SalesOrderItem.name,
            func.sum(SalesOrderItem.quantity),
            func.sum(SalesOrderItem.line_total),
        )
        .join(SalesOrder, SalesOrder.id == SalesOrderItem.order_id)
        .where(SalesOrder.status == OrderStatus.confirmed)
        .group_by(SalesOrderItem.product_id, SalesOrderItem.name)
        .order_by(func.sum(SalesOrderItem.line_total).desc())
        .limit(5)
    ).all()

    return DashboardSummary(
        revenue=float(revenue),
        revenue_30d=float(revenue_30d),
        confirmed_orders=counts[OrderStatus.confirmed.value],
        pending_approvals=counts[OrderStatus.pending_approval.value],
        total_orders=sum(counts.values()),
        low_stock_count=len(
            db.scalars(
                select(Product.id).where(Product.is_active.is_(True), Product.stock_quantity <= Product.reorder_level)
            ).all()
        ),
        inventory_value=float(inventory_value),
        status_counts=counts,
        revenue_trend=[TrendPoint(date=date, revenue=round(values["revenue"], 2), orders=int(values["orders"])) for date, values in sorted(trend_buckets.items())],
        top_products=[
            TopProduct(product_id=product_id, name=name, quantity=int(quantity), revenue=float(revenue))
            for product_id, name, quantity, revenue in top_rows
        ],
        recent_orders=[OrderOut.model_validate(order) for order in recent],
        low_stock=[ProductOut.model_validate(product) for product in low_stock],
    )


def _aware(value: datetime) -> datetime:
    """SQLite returns naive datetimes; treat stored values as UTC."""
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
