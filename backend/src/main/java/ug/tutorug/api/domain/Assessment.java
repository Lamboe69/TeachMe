package ug.tutorug.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** One attempt by a tutor at the quiz for one course unit. */
@Entity
@Table(name = "assessments")
public class Assessment {

    private static final int JSON_LENGTH = 30_000;

    @Id
    private String id = UUID.randomUUID().toString();

    @Column(name = "tutor_id", nullable = false)
    private String tutorId;

    @Column(nullable = false, length = 120)
    private String unit;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AssessmentStatus status = AssessmentStatus.PREPARING;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    private Instant startedAt;
    private Instant expiresAt;
    private Instant finishedAt;

    /** Set while a marking request is running, so two submits cannot both mark it. */
    private Instant markingStartedAt;

    private Integer score;

    @Column(nullable = false)
    private int tabSwitches;

    @Column(nullable = false)
    private int pastes;

    /** True when the development stand-in wrote and marked this, not a real AI. */
    @Column(nullable = false)
    private boolean simulated;

    @Column(length = JSON_LENGTH)
    private String quizJson;

    @Column(length = JSON_LENGTH)
    private String answersJson;

    @Column(length = JSON_LENGTH)
    private String marksJson;

    public String getId() { return id; }
    public String getTutorId() { return tutorId; }
    public void setTutorId(String tutorId) { this.tutorId = tutorId; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public AssessmentStatus getStatus() { return status; }
    public void setStatus(AssessmentStatus status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public void setFinishedAt(Instant finishedAt) { this.finishedAt = finishedAt; }
    public Instant getMarkingStartedAt() { return markingStartedAt; }
    public void setMarkingStartedAt(Instant markingStartedAt) { this.markingStartedAt = markingStartedAt; }
    public Integer getScore() { return score; }
    public void setScore(Integer score) { this.score = score; }
    public int getTabSwitches() { return tabSwitches; }
    public void setTabSwitches(int tabSwitches) { this.tabSwitches = tabSwitches; }
    public int getPastes() { return pastes; }
    public void setPastes(int pastes) { this.pastes = pastes; }
    public boolean isSimulated() { return simulated; }
    public void setSimulated(boolean simulated) { this.simulated = simulated; }
    public String getQuizJson() { return quizJson; }
    public void setQuizJson(String quizJson) { this.quizJson = quizJson; }
    public String getAnswersJson() { return answersJson; }
    public void setAnswersJson(String answersJson) { this.answersJson = answersJson; }
    public String getMarksJson() { return marksJson; }
    public void setMarksJson(String marksJson) { this.marksJson = marksJson; }
}
