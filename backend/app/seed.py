"""Demo dataset: users, catalogue, customers and a few weeks of orders.

Run explicitly with ``python -m app.seed`` or automatically on first start when
``SEED_DEMO_DATA`` is true.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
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
from .security import hash_password
from .services.orders import quantise

USERS = [
    ("Ananya Rao", "admin@northwind.com", "admin123", Role.admin),
    ("Priya Menon", "manager@northwind.com", "manager123", Role.manager),
    ("Daniel Osei", "sales@northwind.com", "sales123", Role.sales),
    ("Sofia Marchetti", "sofia@northwind.com", "sales123", Role.sales),
]

PRODUCTS = [
    ("NW-CER-01", "Stoneware Dinner Plate", "Ceramics", "68.00", "31.00", 60, 15, "/images/mugs.jpg"),
    ("NW-CER-02", "Speckled Mug, Set of 2", "Ceramics", "34.00", "14.00", 140, 30, "/images/mugs.jpg"),
    ("NW-CER-03", "Ribbed Vase, Tall", "Ceramics", "52.00", "22.00", 9, 12, "/images/vase.jpg"),
    ("NW-CER-04", "Carafe & Tumbler", "Ceramics", "46.00", "19.00", 70, 15, "/images/carafe.jpg"),
    ("NW-CER-05", "Serving Bowl, Large", "Ceramics", "84.00", "36.00", 22, 10, "/images/board.jpg"),
    ("NW-TEX-01", "Washed Linen Throw", "Textiles", "96.00", "44.00", 34, 12, "/images/throw.jpg"),
    ("NW-TEX-02", "Waffle Towel Set", "Textiles", "54.00", "23.00", 80, 20, "/images/towels.jpg"),
    ("NW-TEX-03", "Belgian Linen Apron", "Textiles", "38.00", "15.00", 40, 8, "/images/apron.jpg"),
    ("NW-WOD-01", "Oak Serving Board", "Wood", "72.00", "30.00", 40, 10, "/images/board.jpg"),
    ("NW-LGT-01", "Paper Table Lamp", "Lighting", "128.00", "58.00", 52, 8, "/images/lamp.jpg"),
    ("NW-LGT-02", "Taper Candles, Box of 6", "Lighting", "24.00", "9.00", 180, 40, "/images/candle.jpg"),
    ("NW-LGT-03", "Brass Candle Holder", "Lighting", "42.00", "17.00", 4, 10, "/images/candle.jpg"),
    ("NW-HOM-01", "Hinoki Incense Set", "Home", "28.00", "11.00", 66, 15, "/images/incense.jpg"),
    ("NW-GLS-01", "Hand-blown Tumbler", "Glassware", "36.00", "14.00", 48, 12, "/images/glass.jpg"),
]

CUSTOMERS = [
    ("Harbor & Pine", "hello@harborandpine.com", "Portland", "Harbor & Pine Retail"),
    ("Meridian Hotel Group", "procurement@meridianhotels.com", "Austin", "Meridian Hotels"),
    ("The Willow House", "orders@willowhouse.com", "Brooklyn", "The Willow House"),
    ("Studio Kanso", "studio@kanso.com", "Seattle", "Studio Kanso"),
    ("Lark & Loom", "hello@larkloom.com", "Chicago", "Lark & Loom"),
    ("Côte d'Azur Living", "achats@cotedazur.com", "Marseille", "Côte d'Azur Living"),
    ("Field Notes Supply", "buyers@fieldnotes.com", "Denver", "Field Notes Supply"),
]

# (days ago, customer name, [(sku, qty)], status, note)
ORDERS = [
    (13, "Harbor & Pine", [("NW-CER-02", 4), ("NW-CER-01", 2)], OrderStatus.confirmed, None),
    (12, "Meridian Hotel Group", [("NW-TEX-02", 12), ("NW-CER-02", 20)], OrderStatus.confirmed, None),
    (11, "The Willow House", [("NW-LGT-01", 12), ("NW-TEX-01", 6)], OrderStatus.confirmed, None),
    (10, "Studio Kanso", [("NW-WOD-01", 20), ("NW-CER-03", 6)], OrderStatus.confirmed, None),
    (9, "Lark & Loom", [("NW-TEX-03", 12), ("NW-TEX-02", 10)], OrderStatus.confirmed, None),
    (8, "Côte d'Azur Living", [("NW-LGT-01", 6), ("NW-CER-04", 25)], OrderStatus.confirmed, None),
    (7, "Field Notes Supply", [("NW-LGT-02", 40), ("NW-HOM-01", 20)], OrderStatus.confirmed, None),
    (6, "The Willow House", [("NW-CER-01", 20), ("NW-TEX-03", 8)], OrderStatus.confirmed, None),
    (6, "Côte d'Azur Living", [("NW-WOD-01", 5)], OrderStatus.cancelled, "Customer revised their spring assortment."),
    (5, "Studio Kanso", [("NW-LGT-01", 30)], OrderStatus.rejected, "Credit hold on the account — reorder after review."),
    (4, "Harbor & Pine", [("NW-TEX-01", 5), ("NW-TEX-03", 10)], OrderStatus.confirmed, None),
    (3, "The Willow House", [("NW-CER-01", 12), ("NW-CER-05", 6)], OrderStatus.confirmed, None),
    (2, "Meridian Hotel Group", [("NW-CER-02", 60), ("NW-TEX-02", 20)], OrderStatus.pending_approval, "Fits the Q3 refurbishment schedule."),
    (1, "Lark & Loom", [("NW-TEX-01", 10), ("NW-CER-01", 12)], OrderStatus.confirmed, None),
]

THRESHOLD = Decimal("2500.00")


def seed_database(db: Session) -> bool:
    """Insert the demo dataset once. Returns False when data already exists."""
    if db.scalar(select(func.count(User.id))):
        return False

    db.add(
        AppSetting(
            id=1,
            company_name="Northwind Home Goods",
            approval_threshold=THRESHOLD,
            manager_email="manager@northwind.com",
        )
    )

    users = {}
    for name, email, password, role in USERS:
        user = User(name=name, email=email, password_hash=hash_password(password), role=role)
        db.add(user)
        users[email] = user

    products: dict[str, Product] = {}
    for sku, name, category, price, cost, stock, reorder, image in PRODUCTS:
        product = Product(
            sku=sku,
            name=name,
            category=category,
            unit_price=Decimal(price),
            cost_price=Decimal(cost),
            stock_quantity=stock,
            reorder_level=reorder,
            image_url=image,
        )
        db.add(product)
        products[sku] = product

    customers = {}
    for name, email, city, company in CUSTOMERS:
        customer = Customer(name=name, email=email, city=city, company=company)
        db.add(customer)
        customers[name] = customer

    db.flush()

    sales_reps = [users["sales@northwind.com"], users["sofia@northwind.com"]]
    manager = users["manager@northwind.com"]
    now = utcnow()

    for index, (days_ago, customer_name, lines, status, note) in enumerate(ORDERS):
        created_at = now - timedelta(days=days_ago, hours=index % 6, minutes=17 * (index % 4))
        customer = customers[customer_name]
        order = SalesOrder(
            reference="pending",
            customer_id=customer.id,
            created_by_id=sales_reps[index % 2].id,
            status=status,
            subtotal=Decimal("0.00"),
            total=Decimal("0.00"),
            requires_approval=status is not OrderStatus.confirmed or note is not None,
            approval_threshold=THRESHOLD,
            decision_note=note,
            created_at=created_at,
        )
        total = Decimal("0.00")
        for sku, quantity in lines:
            product = products[sku]
            unit_price = quantise(product.unit_price)
            line_total = quantise(unit_price * quantity)
            total += line_total
            order.items.append(
                SalesOrderItem(
                    product_id=product.id,
                    sku=product.sku,
                    name=product.name,
                    quantity=quantity,
                    unit_price=unit_price,
                    line_total=line_total,
                )
            )
        order.subtotal = total
        order.total = total
        order.requires_approval = total >= THRESHOLD
        order.created_at = created_at
        db.add(order)
        db.flush()
        order.reference = f"SO-{order.id:05d}"

        if status is OrderStatus.confirmed:
            order.confirmed_at = created_at + timedelta(hours=2)
            for item in order.items:
                products[item.sku].stock_quantity -= item.quantity
                db.add(
                    StockMovement(
                        product_id=item.product_id,
                        order_id=order.id,
                        kind=MovementKind.order,
                        quantity=-item.quantity,
                        reason=f"Order {order.reference} confirmed",
                        created_by_id=order.created_by_id,
                        created_at=order.confirmed_at,
                    )
                )
        elif status is OrderStatus.rejected:
            order.approved_by_id = manager.id
            order.approved_at = created_at + timedelta(hours=3)

    db.commit()
    return True
