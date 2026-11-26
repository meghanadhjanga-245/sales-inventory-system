from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import EmailLog, Product, SalesOrder, StockMovement


def place_order(client, headers, customer_id: int, lines: list[tuple[int, int]]):
    return client.post(
        "/api/orders",
        headers=headers,
        json={"customer_id": customer_id, "items": [{"product_id": pid, "quantity": qty} for pid, qty in lines]},
    )


def test_login_rejects_bad_credentials_and_returns_a_token(client: TestClient, data: dict) -> None:
    assert client.post("/api/auth/login", json={"email": "sam@test.dev", "password": "nope"}).status_code == 401
    response = client.post("/api/auth/login", json={"email": "SAM@test.dev", "password": "secret123"})
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["role"] == "sales"
    assert body["access_token"]


def test_endpoints_require_authentication(client: TestClient) -> None:
    assert client.get("/api/orders").status_code == 401
    assert client.get("/api/dashboard/summary").status_code == 401


def test_small_order_confirms_immediately_and_deducts_stock(client: TestClient, auth, data: dict, session: Session) -> None:
    headers = auth()
    response = place_order(client, headers, data["customer"].id, [(data["lamp"].id, 2)])
    assert response.status_code == 201, response.text
    order = response.json()
    assert order["status"] == "confirmed"
    assert order["total"] == 800.0
    assert order["reference"].startswith("SO-")

    session.expire_all()
    assert session.get(Product, data["lamp"].id).stock_quantity == 8
    movement = session.scalars(select(StockMovement)).one()
    assert movement.quantity == -2
    confirmation = session.scalars(select(EmailLog).where(EmailLog.category == "order_confirmation")).one()
    assert confirmation.to_email == "buyer@acme.test"


def test_large_order_waits_for_approval_then_deducts_stock(client: TestClient, auth, data: dict, session: Session) -> None:
    headers = auth()
    response = place_order(client, headers, data["customer"].id, [(data["lamp"].id, 3)])
    assert response.status_code == 201
    order = response.json()
    assert order["status"] == "pending_approval"
    assert order["requires_approval"] is True
    assert order["total"] == 1200.0

    session.expire_all()
    # Inventory is untouched while the order waits for a decision.
    assert session.get(Product, data["lamp"].id).stock_quantity == 10
    request_mail = session.scalars(select(EmailLog).where(EmailLog.category == "approval_request")).one()
    assert request_mail.to_email == "boss@test.dev"
    assert order["reference"] in request_mail.subject

    manager_headers = auth("boss@test.dev")
    approved = client.post(f"/api/orders/{order['id']}/approve", headers=manager_headers, json={"note": "Approved for Q3."})
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["status"] == "confirmed"
    assert body["approved_by"]["email"] == "boss@test.dev"
    assert body["decision_note"] == "Approved for Q3."

    session.expire_all()
    assert session.get(Product, data["lamp"].id).stock_quantity == 7
    categories = set(session.scalars(select(EmailLog.category)).all())
    assert {"approval_request", "order_approved", "order_confirmation"} <= categories
    assert session.scalars(select(EmailLog).where(EmailLog.to_email == "sam@test.dev", EmailLog.category == "order_approved")).first()


def test_sales_user_cannot_approve(client: TestClient, auth, data: dict) -> None:
    headers = auth()
    order = place_order(client, headers, data["customer"].id, [(data["lamp"].id, 3)]).json()
    response = client.post(f"/api/orders/{order['id']}/approve", headers=headers, json={})
    assert response.status_code == 403


def test_rejection_keeps_stock_and_closes_the_order(client: TestClient, auth, data: dict, session: Session) -> None:
    order = place_order(client, auth(), data["customer"].id, [(data["lamp"].id, 3)]).json()
    response = client.post(
        f"/api/orders/{order['id']}/reject",
        headers=auth("boss@test.dev"),
        json={"reason": "Margin too thin for this quarter."},
    )
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "rejected"

    session.expire_all()
    assert session.get(Product, data["lamp"].id).stock_quantity == 10
    assert session.scalars(select(StockMovement)).first() is None
    rejected_mail = session.scalars(select(EmailLog).where(EmailLog.category == "order_rejected")).one()
    assert rejected_mail.to_email == "sam@test.dev"
    assert "Margin too thin" in rejected_mail.body

    # A closed order cannot be approved afterwards.
    assert client.post(f"/api/orders/{order['id']}/approve", headers=auth("boss@test.dev"), json={}).status_code == 409


def test_order_beyond_available_stock_is_rejected_without_side_effects(client: TestClient, auth, data: dict, session: Session) -> None:
    response = place_order(client, auth(), data["customer"].id, [(data["mug"].id, 9)])
    assert response.status_code == 409
    body = response.json()
    assert body["details"][0]["available"] == 4
    assert session.scalar(select(func.count(SalesOrder.id))) == 0
    assert session.get(Product, data["mug"].id).stock_quantity == 4


def test_approval_rechecks_stock_after_it_is_sold_elsewhere(client: TestClient, auth, data: dict, session: Session) -> None:
    order = place_order(client, auth(), data["customer"].id, [(data["lamp"].id, 3)]).json()

    product = session.get(Product, data["lamp"].id)
    product.stock_quantity = 1
    session.commit()

    response = client.post(f"/api/orders/{order['id']}/approve", headers=auth("boss@test.dev"), json={})
    assert response.status_code == 409
    assert response.json()["details"][0]["available"] == 1

    session.expire_all()
    stored = session.get(SalesOrder, order["id"])
    assert stored.status.value == "pending_approval"
    assert session.get(Product, data["lamp"].id).stock_quantity == 1


def test_duplicate_product_lines_are_rejected(client: TestClient, auth, data: dict) -> None:
    response = place_order(client, auth(), data["customer"].id, [(data["lamp"].id, 1), (data["lamp"].id, 2)])
    assert response.status_code == 422
    assert "once" in response.json()["detail"]


def test_cancelling_a_confirmed_order_returns_stock(client: TestClient, auth, data: dict, session: Session) -> None:
    order = place_order(client, auth(), data["customer"].id, [(data["lamp"].id, 2)]).json()
    session.expire_all()
    assert session.get(Product, data["lamp"].id).stock_quantity == 8

    response = client.post(f"/api/orders/{order['id']}/cancel", headers=auth(), json={"note": "Customer withdrew."})
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"

    session.expire_all()
    assert session.get(Product, data["lamp"].id).stock_quantity == 10


def test_threshold_is_configurable_by_a_manager(client: TestClient, auth, data: dict) -> None:
    assert client.patch("/api/settings", headers=auth("boss@test.dev"), json={"approval_threshold": 500}).status_code == 200
    order = place_order(client, auth(), data["customer"].id, [(data["lamp"].id, 2)]).json()
    assert order["status"] == "pending_approval"
    assert order["approval_threshold"] == 500.0


def test_dashboard_reports_orders_revenue_and_low_stock(client: TestClient, auth, data: dict) -> None:
    headers = auth()
    place_order(client, headers, data["customer"].id, [(data["lamp"].id, 2)])
    place_order(client, headers, data["customer"].id, [(data["lamp"].id, 3)])

    summary = client.get("/api/dashboard/summary", headers=headers).json()
    assert summary["revenue"] == 800.0
    assert summary["confirmed_orders"] == 1
    assert summary["pending_approvals"] == 1
    assert summary["status_counts"]["pending_approval"] == 1
    assert summary["low_stock"][0]["sku"] in {"M-1", "L-1"}
    assert summary["inventory_value"] == Decimal("8") * Decimal("150") + Decimal("4") * Decimal("8")
