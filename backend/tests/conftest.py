from collections.abc import Iterator
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import AppSetting, Customer, OrderStatus, Product, Role, User
from app.security import hash_password


@pytest.fixture()
def session() -> Iterator[Session]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    db = factory()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(engine)


@pytest.fixture()
def client(session: Session) -> Iterator[TestClient]:
    def override() -> Iterator[Session]:
        yield session

    app.dependency_overrides[get_db] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def data(session: Session) -> dict:
    """Two products, a customer, one salesperson and one manager."""
    session.add(AppSetting(id=1, company_name="Test Co", approval_threshold=Decimal("1000.00"), manager_email="boss@test.dev"))
    manager = User(name="Morgan Lee", email="boss@test.dev", password_hash=hash_password("secret123"), role=Role.manager)
    sales = User(name="Sam Rivera", email="sam@test.dev", password_hash=hash_password("secret123"), role=Role.sales)
    customer = Customer(name="Acme Retail", email="buyer@acme.test", company="Acme")
    lamp = Product(sku="L-1", name="Lamp", category="Lighting", unit_price=Decimal("400.00"), cost_price=Decimal("150.00"), stock_quantity=10, reorder_level=2)
    mug = Product(sku="M-1", name="Mug", category="Ceramics", unit_price=Decimal("25.00"), cost_price=Decimal("8.00"), stock_quantity=4, reorder_level=5)
    session.add_all([manager, sales, customer, lamp, mug])
    session.commit()
    return {"manager": manager, "sales": sales, "customer": customer, "lamp": lamp, "mug": mug}


@pytest.fixture()
def auth(client: TestClient, data: dict):
    def login(email: str = "sam@test.dev") -> dict[str, str]:
        response = client.post("/api/auth/login", json={"email": email, "password": "secret123"})
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return login


__all__ = ["OrderStatus"]
