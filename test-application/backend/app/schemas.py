from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field

# --- Product Schemas ---
class ProductBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str
    price: float = Field(..., gt=0)
    category: str = Field(..., min_length=1, max_length=100)
    stock: int = Field(..., ge=0)
    image_url: str

class ProductResponse(ProductBase):
    id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# --- Order Schemas ---
class OrderItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(..., gt=0)

class OrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    unit_price: float
    total_price: float

    class Config:
        from_attributes = True

class OrderCreate(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=255)
    customer_email: str = Field(..., min_length=5, max_length=255)
    shipping_address: str = Field(..., min_length=5)
    items: List[OrderItemCreate] = Field(..., min_items=1)

class OrderResponse(BaseModel):
    id: int
    customer_name: str
    customer_email: str
    shipping_address: str
    total_amount: float
    status: str
    created_at: Optional[datetime] = None
    items: List[OrderItemResponse]

    class Config:
        from_attributes = True

# --- Health Schemas ---
class HealthResponse(BaseModel):
    status: str
    timestamp: str
    service: str
    database: str
    details: Optional[dict] = None

# --- Chaos Schemas ---
class ChaosStatusResponse(BaseModel):
    db_failure_active: bool
    latency_ms: int
    allocated_memory_mb: float
    cpu_spike_active: bool
    active_threads: int
