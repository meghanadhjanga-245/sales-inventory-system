from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import get_current_user, require_manager
from ..models import EmailLog, User
from ..schemas import EmailLogOut, SettingsOut, SettingsUpdate
from ..services.orders import get_settings_row

router = APIRouter(tags=["settings"])


@router.get("/settings", response_model=SettingsOut)
def read_settings(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> SettingsOut:
    setting = get_settings_row(db)
    db.commit()
    return SettingsOut.model_validate(setting)


@router.patch("/settings", response_model=SettingsOut)
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_manager),
) -> SettingsOut:
    setting = get_settings_row(db)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(setting, field, value)
    db.commit()
    db.refresh(setting)
    return SettingsOut.model_validate(setting)


@router.get("/notifications", response_model=list[EmailLogOut])
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_manager),
) -> list[EmailLogOut]:
    rows = db.scalars(select(EmailLog).order_by(EmailLog.created_at.desc(), EmailLog.id.desc()).limit(limit)).all()
    return [EmailLogOut.model_validate(row) for row in rows]
