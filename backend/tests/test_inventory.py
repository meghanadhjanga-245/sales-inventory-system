from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Product, StockMovement

PRODUCT = {
    "sku": "bowl-1",
    "name": "Serving Bowl",
    "category": "Ceramics",
    "unit_price": 40,
    "cost_price": 12,
    "stock_quantity": 15,
    "reorder_level": 4,
}


def test_manager_creates_a_product_with_opening_stock(client: TestClient, auth, data: dict, session: Session) -> None:
    response = client.post("/api/products", headers=auth("boss@test.dev"), json=PRODUCT)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["sku"] == "BOWL-1"  # the schema normalises SKUs
    assert body["stock_quantity"] == 15

    movement = session.scalars(select(StockMovement).where(StockMovement.product_id == body["id"])).one()
    assert movement.kind.value == "intake"
    assert movement.quantity == 15


def test_stock_adjustment_is_recorded_and_cannot_go_negative(client: TestClient, auth, data: dict, session: Session) -> None:
    headers = auth("boss@test.dev")
    product = client.post("/api/products", headers=headers, json=PRODUCT).json()

    adjusted = client.post(
        f"/api/products/{product['id']}/adjustments",
        headers=headers,
        json={"quantity": -5, "reason": "Breakage write-off"},
    )
    assert adjusted.status_code == 200
    assert adjusted.json()["stock_quantity"] == 10

    refused = client.post(
        f"/api/products/{product['id']}/adjustments",
        headers=headers,
        json={"quantity": -100, "reason": "Stock take"},
    )
    assert refused.status_code == 409

    session.expire_all()
    assert session.get(Product, product["id"]).stock_quantity == 10
    assert len(session.scalars(select(StockMovement).where(StockMovement.product_id == product["id"])).all()) == 2


def test_duplicate_skus_are_refused(client: TestClient, auth, data: dict) -> None:
    headers = auth("boss@test.dev")
    assert client.post("/api/products", headers=headers, json=PRODUCT).status_code == 201
    duplicate = client.post("/api/products", headers=headers, json={**PRODUCT, "name": "Another bowl"})
    assert duplicate.status_code == 409
    assert "SKU" in duplicate.json()["detail"]


def test_sales_cannot_change_the_catalogue(client: TestClient, auth, data: dict) -> None:
    sales = auth()
    assert client.post("/api/products", headers=sales, json=PRODUCT).status_code == 403
    assert client.patch(f"/api/products/{data['lamp'].id}", headers=sales, json={"unit_price": 1}).status_code == 403
    assert client.patch("/api/settings", headers=sales, json={"approval_threshold": 1}).status_code == 403
    assert client.get("/api/notifications", headers=sales).status_code == 403
