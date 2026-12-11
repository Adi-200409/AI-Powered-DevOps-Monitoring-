import asyncio
import logging
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Order, OrderItem, Product
from app.schemas import OrderCreate, OrderResponse
from app.chaos import chaos_engine

router = APIRouter(prefix="/api/orders", tags=["Orders"])
logger = logging.getLogger("ecommerce-backend")

@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(
    order_in: OrderCreate,
    db: Session = Depends(get_db),
):
    # Apply simulated chaos latency if active
    if chaos_engine.latency_ms > 0:
        await asyncio.sleep(chaos_engine.latency_ms / 1000.0)

    # Check simulated DB failure
    if chaos_engine.db_failure_active:
        logger.error(
            "Database connection failed while creating order: connection refused to ecommerce-db:5432",
            extra={"endpoint": "/api/orders", "file": "orders.py", "line": 28}
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection error: could not connect to PostgreSQL server"
        )

    try:
        total_amount = 0.0
        order_items_to_create = []

        # Validate stock and calculate totals
        for item in order_in.items:
            product = db.query(Product).filter(Product.id == item.product_id).with_for_update().first()
            if not product:
                logger.warning(
                    f"Order rejection: Product id {item.product_id} does not exist",
                    extra={"endpoint": "/api/orders", "file": "orders.py", "line": 44}
                )
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Product with id {item.product_id} not found"
                )

            if product.stock < item.quantity:
                logger.warning(
                    f"Insufficient stock for '{product.name}' (id: {product.id}). Requested: {item.quantity}, Available: {product.stock}",
                    extra={"endpoint": "/api/orders", "file": "orders.py", "line": 53}
                )
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Insufficient stock for {product.name}. Only {product.stock} available."
                )

            # Decrement stock
            product.stock -= item.quantity
            item_total = float(product.price) * item.quantity
            total_amount += item_total

            order_items_to_create.append({
                "product_id": product.id,
                "product_name": product.name,
                "quantity": item.quantity,
                "unit_price": float(product.price),
                "total_price": item_total,
            })

        # Create Order record
        new_order = Order(
            customer_name=order_in.customer_name,
            customer_email=order_in.customer_email,
            shipping_address=order_in.shipping_address,
            total_amount=round(total_amount, 2),
            status="COMPLETED",
        )
        db.add(new_order)
        db.flush()  # Populates new_order.id

        # Create Order Items
        for item_data in order_items_to_create:
            order_item = OrderItem(
                order_id=new_order.id,
                product_id=item_data["product_id"],
                product_name=item_data["product_name"],
                quantity=item_data["quantity"],
                unit_price=item_data["unit_price"],
                total_price=item_data["total_price"],
            )
            db.add(order_item)

        db.commit()
        db.refresh(new_order)

        logger.info(
            f"Order #{new_order.id} placed successfully for {order_in.customer_email}. Total: ${total_amount:.2f}",
            extra={"endpoint": "/api/orders", "file": "orders.py", "line": 101, "order_id": new_order.id}
        )
        return new_order

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        logger.error(
            f"Transaction failed during order checkout: {str(e)}",
            exc_info=True,
            extra={"endpoint": "/api/orders", "file": "orders.py", "line": 113}
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process checkout transaction"
        )


@router.get("", response_model=List[OrderResponse])
async def list_orders(
    db: Session = Depends(get_db),
):
    # Apply simulated chaos latency if active
    if chaos_engine.latency_ms > 0:
        await asyncio.sleep(chaos_engine.latency_ms / 1000.0)

    # Check simulated DB failure
    if chaos_engine.db_failure_active:
        logger.error(
            "Database connection failed while fetching orders: connection refused to ecommerce-db:5432",
            extra={"endpoint": "/api/orders", "file": "orders.py", "line": 133}
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection error: could not connect to PostgreSQL server"
        )

    try:
        orders = db.query(Order).order_by(Order.created_at.desc()).limit(50).all()
        return orders
    except Exception as e:
        logger.error(
            f"Failed to query orders list: {str(e)}",
            exc_info=True,
            extra={"endpoint": "/api/orders", "file": "orders.py", "line": 146}
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal error querying order history"
        )
