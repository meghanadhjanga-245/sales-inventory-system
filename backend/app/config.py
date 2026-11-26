"""Runtime configuration, read from the environment (or backend/.env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Northwind Sales & Inventory"
    environment: str = "development"

    # MySQL by default; SQLite is accepted so the API can run without a server.
    database_url: str = "sqlite:///./sales.db"

    # At least 32 bytes keeps HS256 happy; override in production.
    secret_key: str = "dev-only-secret-key-change-me-before-you-ship-this"
    access_token_minutes: int = 60 * 12
    cors_origin_regex: str = r"http://(localhost|127\.0\.0\.1)(:\d+)?"
    # Exact extra origins for a deployed frontend, comma separated.
    cors_origins: str = ""

    # Orders at or above this amount need a manager's approval.
    approval_threshold: float = 5000
    seed_demo_data: bool = True

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = "orders@northwind.com"
    smtp_starttls: bool = True
    manager_email: str = "manager@northwind.com"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
