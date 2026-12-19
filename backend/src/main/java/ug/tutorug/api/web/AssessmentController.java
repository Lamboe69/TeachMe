package ug.tutorug.api.web;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import ug.tutorug.api.dto.request.AssessmentAnswersRequest;
import ug.tutorug.api.dto.response.AssessmentOverviewResponse;
import ug.tutorug.api.service.assessment.AssessmentService;

/** A tutor's own entrance assessment. Every call returns the refreshed overview. */
@RestController
@RequestMapping("/api/assessments")
public class AssessmentController {

    private final AssessmentService service;

    public AssessmentController(AssessmentService service) {
        this.service = service;
    }

    @GetMapping
    public AssessmentOverviewResponse mine() {
        return service.overview();
    }

    /** {@code notes} may repeat: lecture notes often come as several files or photos. */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public AssessmentOverviewResponse prepare(
            @RequestParam String unit, @RequestParam List<MultipartFile> notes) {
        return service.prepare(unit, notes);
    }

    @PostMapping("/{id}/start")
    public AssessmentOverviewResponse start(@PathVariable String id) {
        return service.start(id);
    }

    @PostMapping("/{id}/discard")
    public AssessmentOverviewResponse discard(@PathVariable String id) {
        return service.discard(id);
    }

    @PutMapping("/{id}/answers")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void save(@PathVariable String id, @Valid @RequestBody AssessmentAnswersRequest request) {
        service.saveAnswers(id, request);
    }

    @PostMapping("/{id}/submit")
    public AssessmentOverviewResponse submit(
            @PathVariable String id, @Valid @RequestBody AssessmentAnswersRequest request) {
        return service.submit(id, request);
    }
}
