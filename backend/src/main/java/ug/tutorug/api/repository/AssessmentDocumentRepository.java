package ug.tutorug.api.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import ug.tutorug.api.domain.AssessmentDocument;

public interface AssessmentDocumentRepository extends JpaRepository<AssessmentDocument, String> {

    List<AssessmentDocument> findByAssessmentId(String assessmentId);

    List<AssessmentDocument> findByAssessmentIdIn(List<String> assessmentIds);
}
