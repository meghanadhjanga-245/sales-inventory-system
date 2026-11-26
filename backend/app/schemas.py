"""Request/response models. Money crosses the API as JSON numbers."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .models import EmailStatus, OrderStatus, Role


# --- auth -------------------------------------------------------------------


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserOut


# --- products ---------------------------------------------------------------


class ProductInput(BaseModel):
    sku: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    unit_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    cost_price: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    stock_quantity: int = Field(default=0, ge=0, le=1_000_000)
    reorder_level: int = Field(default=0, ge=0, le=1_000_000)
    image_url: str | None = Field(default=None, max_length=255)
    is_active: bool = True

    @field_validator("sku")
    @classmethod
    def normalise_sku(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("name", "category")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    unit_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    cost_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    reorder_level: int | None = Field(default=None, ge=0, le=1_000_000)
    image_url: str | None = Field(default=None, max_length=255)
    is_active: bool | None = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    name: str
    category: str
    unit_price: float
    cost_price: float
    stock_quantity: int
    reorder_level: int
    image_url: str | None
    is_active: bool


class StockAdjustment(BaseModel):
    quantity: int = Field(description="Signed change: positive receives stock, negative writes it off.")
    reason: str = Field(min_length=2, max_length=200)

    @field_validator("quantity")
    @classmethod
    def not_zero(cls, value: int) -> int:
        if value == 0:
            raise ValueError("Enter a non-zero quantity.")
        return value


class StockMovementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    order_id: int | None
    kind: str
    quantity: int
    reason: str
    created_at: datetime


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    categories: list[str]


# --- customers --------------------------------------------------------------


class CustomerInput(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=40)
    company: str | None = Field(default=None, max_length=160)
    city: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    company: str | None = Field(default=None, max_length=160)
    city: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)
    is_active: bool | None = None


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    phone: str | None
    company: str | None
    city: str | None
    notes: str | None
    is_active: bool
    created_at: datetime


class CustomerPage(BaseModel):
    items: list[CustomerOut]
    total: int


# --- orders -----------------------------------------------------------------


class OrderItemInput(BaseModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=10_000)


class OrderCreate(BaseModel):
    customer_id: int = Field(gt=0)
    items: list[OrderItemInput] = Field(min_length=1, max_length=50)
    note: str | None = Field(default=None, max_length=1000)


class DecisionRequest(BaseModel):
    note: str | None = Field(default=None, max_length=1000)


class RejectionRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)


class CustomerSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    company: str | None


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    sku: str
    name: str
    quantity: int
    unit_price: float
    line_total: float


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reference: str
    status: OrderStatus
    customer: CustomerSummary
    created_by: UserSummary
    approved_by: UserSummary | None
    items: list[OrderItemOut]
    subtotal: float
    total: float
    requires_approval: bool
    approval_threshold: float
    decision_note: str | None
    approved_at: datetime | None
    confirmed_at: datetime | None
    created_at: datetime


class OrderPage(BaseModel):
    items: list[OrderOut]
    total: int
    counts: dict[str, int]


# --- dashboard & settings ---------------------------------------------------


class TrendPoint(BaseModel):
    date: str
    revenue: float
    orders: int


class TopProduct(BaseModel):
    product_id: int
    name: str
    quantity: int
    revenue: float


class DashboardSummary(BaseModel):
    revenue: float
    revenue_30d: float
    confirmed_orders: int
    pending_approvals: int
    total_orders: int
    low_stock_count: int
    inventory_value: float
    status_counts: dict[str, int]
    revenue_trend: list[TrendPoint]
    top_products: list[TopProduct]
    recent_orders: list[OrderOut]
    low_stock: list[ProductOut]


class SettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    company_name: str
    approval_threshold: float
    manager_email: str
    updated_at: datetime


class SettingsUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=160)
    approval_threshold: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    manager_email: EmailStr | None = None


class EmailLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int | None
    to_email: str
    subject: str
    body: str
    category: str
    status: EmailStatus
    error: str | None
    created_at: datetime
