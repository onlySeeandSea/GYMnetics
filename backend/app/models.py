"""Import every model so Alembic autogenerate and metadata.create_all see them."""

from app.modules.nutrition.models import FoodItem, FoodLog  # noqa: F401
from app.modules.personalization.models import (  # noqa: F401
    PersonalizationSettings,
    RecommendationFeedback,
    RecommendationHistory,
    RoutinePattern,
    UserBehaviorEvent,
    UserPreference,
    UserPreferenceHistory,
)
from app.modules.users.models import User  # noqa: F401
from app.modules.workouts.models import WorkoutSession  # noqa: F401
from app.modules.tracking.models import (  # noqa: F401
    BodyMeasurement,
    BodyProfile,
    CustomFood,
    Recipe,
    Routine,
    Supplement,
    SupplementLog,
    UserSetting,
    WaterLog,
    WeightLog,
)
