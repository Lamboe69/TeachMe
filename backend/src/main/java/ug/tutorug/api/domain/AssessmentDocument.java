package ug.tutorug.api.domain;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/** A page or file of lecture notes a tutor uploaded for an assessment. Only admins can download it. */
@Entity
@Table(name = "assessment_documents")
public class AssessmentDocument {

    /** H2 caps a binary column at 1 MB, so files are stored in pieces. */
    private static final int CHUNK_BYTES = 500_000;

    @Id
    private String id = UUID.randomUUID().toString();

    @Column(name = "assessment_id", nullable = false)
    private String assessmentId;

    @Column(nullable = false)
    private String fileName;

    @Column(nullable = false, length = 100)
    private String contentType;

    @Column(nullable = false)
    private long sizeBytes;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "assessment_document_chunks", joinColumns = @JoinColumn(name = "document_id"))
    @OrderColumn(name = "chunk_order")
    @Column(name = "data", nullable = false, length = CHUNK_BYTES)
    private List<byte[]> chunks = new ArrayList<>();

    protected AssessmentDocument() {
    }

    public AssessmentDocument(String assessmentId, String fileName, String contentType, byte[] content) {
        this.assessmentId = assessmentId;
        this.fileName = fileName;
        this.contentType = contentType;
        this.sizeBytes = content.length;
        for (int from = 0; from < content.length; from += CHUNK_BYTES) {
            chunks.add(Arrays.copyOfRange(content, from, Math.min(from + CHUNK_BYTES, content.length)));
        }
    }

    /** Needs an open transaction: the pieces load lazily. */
    public byte[] content() {
        ByteArrayOutputStream out = new ByteArrayOutputStream((int) sizeBytes);
        chunks.forEach(out::writeBytes);
        return out.toByteArray();
    }

    public String getId() { return id; }
    public String getAssessmentId() { return assessmentId; }
    public String getFileName() { return fileName; }
    public String getContentType() { return contentType; }
    public long getSizeBytes() { return sizeBytes; }
}
