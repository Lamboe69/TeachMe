package ug.tutorug.api.dto.response;

import ug.tutorug.api.domain.AssessedUnit;

public record AssessedUnitResponse(String unit, int score, String passedAt, boolean approved) {

    public static AssessedUnitResponse from(AssessedUnit unit) {
        return new AssessedUnitResponse(unit.unit(), unit.score(), unit.passedAt().toString(), unit.approved());
    }
}
