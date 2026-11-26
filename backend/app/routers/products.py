from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user, require_manager
from ..errors import ConflictError, NotFoundError
from ..models import MovementKind, Product, StockMovement, User
from ..schemas import ProductInput, ProductOut, ProductPage, ProductUpdate, StockAdjustment, StockMovementOut

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=ProductPage)
def list_products(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=80),
    low_stock: bool = False,
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ProductPage:
    stmt = select(Product)
    if q:
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(Product.name).like(term), func.lower(Product.sku).like(term)))
    if category:
        stmt = stmt.where(Product.category == category)
    if low_stock:
        stmt = stmt.where(Product.stock_quantity <= Product.reorder_level)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = db.scalars(stmt.order_by(Product.name).offset(offset).limit(limit)).all()
    categories = db.scalars(select(Product.category).distinct().order_by(Product.category)).all()
    return ProductPage(
        items=[ProductOut.model_validate(product) for product in items],
        total=total,
        categories=list(categories),
    )


@router.post("", response_model=ProductOut, status_code=201)
def create_product(
    payload: ProductInput,
    db: Session = Depends(get_db),
    user: User = Depends(require_manager),
) -> ProductOut:
    if db.scalars(select(Product).where(Product.sku == payload.sku)).first():
        raise ConflictError(f"SKU {payload.sku} is already in use.")
    product = Product(**payload.model_dump())
    db.add(product)
    db.flush()
    if product.stock_quantity:
        db.add(
            StockMovement(
                product_id=product.id,
                kind=MovementKind.intake,
                quantity=product.stock_quantity,
                reason="Opening stock",
                created_by_id=user.id,
            )
        )
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_manager),
) -> ProductOut:
    product = db.get(Product, product_id)
    if product is None:
        raise NotFoundError("That product does not exist.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.post("/{product_id}/adjustments", response_model=ProductOut)
def adjust_stock(
    product_id: int,
    payload: StockAdjustment,
    db: Session = Depends(get_db),
    user: User = Depends(require_manager),
) -> ProductOut:
    product = db.scalars(select(Product).where(Product.id == product_id).with_for_update()).first()
    if product is None:
        raise NotFoundError("That product does not exist.")
    if product.stock_quantity + payload.quantity < 0:
        raise ConflictError(f"{product.name} only has {product.stock_quantity} in stock.")

    product.stock_quantity += payload.quantity
    db.add(
        StockMovement(
            product_id=product.id,
            kind=MovementKind.intake if payload.quantity > 0 else MovementKind.adjustment,
            quantity=payload.quantity,
            reason=payload.reason,
            created_by_id=user.id,
        )
    )
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.get("/{product_id}/movements", response_model=list[StockMovementOut])
def product_movements(
    product_id: int,
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[StockMovementOut]:
    rows = db.scalars(
        select(StockMovement)
        .where(StockMovement.product_id == product_id)
        .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
        .limit(limit)
    ).all()
    return [StockMovementOut.model_validate(row) for row in rows]
