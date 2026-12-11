import asyncio
import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database import get_db
from app.models import Product
from app.schemas import ProductResponse
from app.chaos import chaos_engine

router = APIRouter(prefix="/api/products", tags=["Products"])
logger = logging.getLogger("ecommerce-backend")

@router.get("", response_model=List[ProductResponse])
async def list_products(
    category: Optional[str] = Query(None, description="Filter products by category name"),
    search: Optional[str] = Query(None, description="Search products by title or description"),
    db: Session = Depends(get_db),
):
    # Apply simulated chaos latency if active
    if chaos_engine.latency_ms > 0:
        await asyncio.sleep(chaos_engine.latency_ms / 1000.0)

    # Check simulated DB failure
    if chaos_engine.db_failure_active:
        logger.error(
            "Database connection failed while fetching products list: connection refused to ecommerce-db:5432",
            extra={"endpoint": "/api/products", "file": "products.py", "line": 29}
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection error: could not connect to PostgreSQL server"
        )

    try:
        query = db.query(Product)
        if category and category.lower() != "all":
            query = query.filter(Product.category.ilike(f"%{category}%"))
        if search:
            search_term = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    Product.name.ilike(search_term),
                    Product.description.ilike(search_term)
                )
            )
        products = query.order_by(Product.id.asc()).all()
        return products
    except Exception as e:
        logger.error(
            f"Failed to query products from database: {str(e)}",
            exc_info=True,
            extra={"endpoint": "/api/products", "file": "products.py", "line": 52}
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal error querying products catalog"
        )


@router.get("/{product_id}", response_model=ProductResponse)
async def get_product(
    product_id: int,
    db: Session = Depends(get_db),
):
    # Apply simulated chaos latency if active
    if chaos_engine.latency_ms > 0:
        await asyncio.sleep(chaos_engine.latency_ms / 1000.0)

    # Check simulated DB failure
    if chaos_engine.db_failure_active:
        logger.error(
            f"Database connection failed while retrieving product {product_id}",
            extra={"endpoint": f"/api/products/{product_id}", "file": "products.py", "line": 74}
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection error: could not connect to PostgreSQL server"
        )

    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        logger.warning(
            f"Product with id={product_id} not found in catalog",
            extra={"endpoint": f"/api/products/{product_id}", "file": "products.py", "line": 84}
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with id {product_id} not found"
        )
    return product
