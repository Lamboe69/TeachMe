package ug.tutorug.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.Instant;

/** A course unit a tutor passed the assessment for. Public only once {@code approved}. */
@Embeddable
public record AssessedUnit(
        @Column(nullable = false, length = 120) String unit,
        @Column(nullable = false) int score,
        @Column(name = "passed_at", nullable = false) Instant passedAt,
        @Column(nullable = false) boolean approved) {

    public AssessedUnit approve() {
        return new AssessedUnit(unit, score, passedAt, true);
    }
}
