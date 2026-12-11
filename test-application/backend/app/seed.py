import logging
from sqlalchemy.orm import Session
from app.models import Product

logger = logging.getLogger("ecommerce-backend")

SAMPLE_PRODUCTS = [
    {
        "name": "CloudPro Wireless Noise-Cancelling Headphones",
        "description": "Premium active noise cancellation, 40-hour battery life, and crystal-clear acoustic drivers designed for deep focus.",
        "price": 249.99,
        "category": "Electronics",
        "stock": 45,
        "image_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Mechanical Tenkeyless RGB Keyboard",
        "description": "Tactile hot-swappable mechanical switches, aluminum frame, customizable per-key RGB backlighting, and USB-C detachable cable.",
        "price": 129.50,
        "category": "Electronics",
        "stock": 30,
        "image_url": "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Ergonomic Precision Wireless Mouse",
        "description": "Ergonomic vertical contour, dual Bluetooth + 2.4GHz wireless connectivity, 4000 DPI sensor, and ultra-quiet switches.",
        "price": 79.99,
        "category": "Electronics",
        "stock": 60,
        "image_url": "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Ultra-Wide 34-Inch Curved Productivity Monitor",
        "description": "WQHD 3440x1440 IPS panel with 100Hz refresh rate, USB-C 90W power delivery, and HDR400 for maximum workspace efficiency.",
        "price": 599.00,
        "category": "Electronics",
        "stock": 15,
        "image_url": "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Heavyweight French Terry Pullover Hoodie",
        "description": "Crafted from 100% organic cotton, brushed interior fleece, ribbed cuffs, and relaxed athletic silhouette in charcoal gray.",
        "price": 88.00,
        "category": "Apparel",
        "stock": 50,
        "image_url": "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Tech Commuter Waterproof Shell Jacket",
        "description": "Breathable 3-layer Gore-Tex membrane, taped seams, articulated sleeves, and reflective safety accents for urban commuters.",
        "price": 185.00,
        "category": "Apparel",
        "stock": 25,
        "image_url": "https://images.unsplash.com/photo-1544441893-675973e31985?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Everyday Merino Wool Crewneck Sweater",
        "description": "Ultra-fine Australian Merino wool that is naturally moisture-wicking, odor-resistant, and temperature-regulating.",
        "price": 115.00,
        "category": "Apparel",
        "stock": 40,
        "image_url": "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Minimalist Cordura Daily Backpack 24L",
        "description": "Weatherproof 1000D Cordura nylon with padded 16-inch laptop compartment, luggage pass-through, and hidden passport pocket.",
        "price": 140.00,
        "category": "Accessories",
        "stock": 35,
        "image_url": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Insulated Stainless Steel Thermal Bottle 750ml",
        "description": "Double-wall vacuum insulation keeps liquids ice cold for 24 hours or piping hot for 12 hours. Matte powder-coat finish.",
        "price": 34.50,
        "category": "Accessories",
        "stock": 100,
        "image_url": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Handcrafted Top-Grain Leather Desk Mat",
        "description": "Full-grain vegetable-tanned leather surface with non-slip natural cork backing. Develops a rich custom patina over time.",
        "price": 65.00,
        "category": "Workspace",
        "stock": 55,
        "image_url": "https://images.unsplash.com/photo-1581291518857-4e27b48ff24e?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Aluminum Monitor Riser Stand with USB Hub",
        "description": "Solid anodized aluminum alloy platform with integrated 4-port USB 3.0 hub and space-saving keyboard storage underneath.",
        "price": 49.99,
        "category": "Workspace",
        "stock": 40,
        "image_url": "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=800&q=80",
    },
    {
        "name": "Smart LED Desk Task Light with Ambient Sensor",
        "description": "Auto-dimming circadian lighting, adjustable color temperature (2700K-6500K), glare-free asymmetrical optical design, and touch bar.",
        "price": 95.00,
        "category": "Workspace",
        "stock": 28,
        "image_url": "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80",
    },
]

def seed_products(db: Session):
    """Seed sample products if database is currently empty."""
    try:
        count = db.query(Product).count()
        if count == 0:
            logger.info(
                "Database products table is empty. Seeding %d initial products...",
                len(SAMPLE_PRODUCTS),
                extra={"endpoint": "startup", "line": 110, "file": "seed.py"}
            )
            for item in SAMPLE_PRODUCTS:
                product = Product(**item)
                db.add(product)
            db.commit()
            logger.info(
                "Successfully seeded %d sample products into the database.",
                len(SAMPLE_PRODUCTS),
                extra={"endpoint": "startup", "line": 118, "file": "seed.py"}
            )
        else:
            logger.info(
                "Database already contains %d products. Skipping seeding.",
                count,
                extra={"endpoint": "startup", "line": 124, "file": "seed.py"}
            )
    except Exception as e:
        logger.error(
            "Failed to seed products during startup: %s",
            str(e),
            exc_info=True,
            extra={"endpoint": "startup", "line": 131, "file": "seed.py"}
        )
        db.rollback()
