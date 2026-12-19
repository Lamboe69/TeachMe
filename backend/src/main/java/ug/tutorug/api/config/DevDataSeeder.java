package ug.tutorug.api.config;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import ug.tutorug.api.domain.AssessedUnit;
import ug.tutorug.api.domain.AvailabilitySlot;
import ug.tutorug.api.domain.MobileNetwork;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.Wallet;
import ug.tutorug.api.domain.WalletTransaction;
import ug.tutorug.api.domain.WalletTransactionType;
import ug.tutorug.api.dto.request.CreateReviewRequest;
import ug.tutorug.api.dto.request.CreateSessionRequest;
import ug.tutorug.api.dto.request.MobileMoneyRequest;
import ug.tutorug.api.dto.request.RegisterRequest;
import ug.tutorug.api.repository.EscrowRepository;
import ug.tutorug.api.repository.ReviewRepository;
import ug.tutorug.api.repository.SessionMessageRepository;
import ug.tutorug.api.repository.SessionRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.repository.WalletTransactionRepository;
import ug.tutorug.api.service.AuthService;
import ug.tutorug.api.service.ReviewService;
import ug.tutorug.api.service.SessionService;
import ug.tutorug.api.service.WalletService;
import ug.tutorug.api.util.Scheduling;

/**
 * Fills an empty <em>local development</em> database with a realistic Ugandan
 * campus marketplace: verified tutors, tutors awaiting vetting, students,
 * ~60 sessions in every status, reviews, top-ups, withdrawals, a disputed
 * session or two and a suspended student.
 *
 * <p>Everything money-related goes through the real services (registration,
 * simulated top-ups, booking, accept/complete/cancel/dispute, reviews,
 * withdrawals), so wallets, escrow, the ledger and platform fees are exactly
 * what the app would have produced. Past sessions are booked at a far-future
 * "staging" slot (the booking API only accepts future times), then moved to
 * their real past date before they are completed; afterwards every timestamp
 * (session, escrow, ledger rows, messages, reviews, sign-up dates) is
 * back-dated so the data spreads over the last ~6 months.
 *
 * <p>Only active with the {@code dev} profile <em>and</em>
 * {@code app.dev-seed.enabled=true}; never with {@code postgres}/{@code prod}.
 * Runs once: skipped as soon as any student or tutor exists. The whole seed is
 * one transaction, so a failure leaves the database empty (and logs why).
 * It creates no announcements and no audit entries: those reflect real admin work.
 */
@Component
@Profile("dev & !postgres & !prod")
@ConditionalOnProperty(name = "app.dev-seed.enabled", havingValue = "true")
@Order(Ordered.LOWEST_PRECEDENCE)
public class DevDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);

    static final String PASSWORD = "Demo1234!";
    private static final String DOMAIN = "@demo.tutorug.local";

    private final AuthService authService;
    private final SessionService sessionService;
    private final ReviewService reviewService;
    private final WalletService walletService;
    private final UserRepository userRepository;
    private final TutorProfileRepository tutorProfileRepository;
    private final SessionRepository sessionRepository;
    private final EscrowRepository escrowRepository;
    private final WalletRepository walletRepository;
    private final WalletTransactionRepository transactionRepository;
    private final ReviewRepository reviewRepository;
    private final SessionMessageRepository messageRepository;
    private final TransactionTemplate transactionTemplate;
    private final ZoneId zone;

    private final Random random = new Random(20261217L);
    private final Map<String, Instant> firstActivity = new HashMap<>();
    private final Map<String, String> phones = new HashMap<>();
    private final Set<String> busy = new HashSet<>();
    private final Map<String, Integer> counts = new HashMap<>();

    public DevDataSeeder(
            AuthService authService,
            SessionService sessionService,
            ReviewService reviewService,
            WalletService walletService,
            UserRepository userRepository,
            TutorProfileRepository tutorProfileRepository,
            SessionRepository sessionRepository,
            EscrowRepository escrowRepository,
            WalletRepository walletRepository,
            WalletTransactionRepository transactionRepository,
            ReviewRepository reviewRepository,
            SessionMessageRepository messageRepository,
            TransactionTemplate transactionTemplate,
            AppProperties properties) {
        this.authService = authService;
        this.sessionService = sessionService;
        this.reviewService = reviewService;
        this.walletService = walletService;
        this.userRepository = userRepository;
        this.tutorProfileRepository = tutorProfileRepository;
        this.sessionRepository = sessionRepository;
        this.escrowRepository = escrowRepository;
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.reviewRepository = reviewRepository;
        this.messageRepository = messageRepository;
        this.transactionTemplate = transactionTemplate;
        this.zone = ZoneId.of(properties.getTimeZone());
    }

    /** Demo tutors were vetted before assessments existed; give each a plausible pass in every seeded unit. */
    private static void addSampleAssessment(TutorProfile profile, Instant passedAt) {
        VERIFIED.stream().filter(seed -> email(seed.name()).equals(profile.getUser().getEmail()))
                .flatMap(seed -> seed.subjects().stream())
                .filter(unit -> profile.getAssessedUnits().stream().noneMatch(u -> u.unit().equalsIgnoreCase(unit)))
                .forEach(unit -> profile.getAssessedUnits().add(
                        new AssessedUnit(unit, 74 + Math.floorMod(unit.hashCode(), 20), passedAt, true)));
    }

    /** Development databases seeded before assessments were added. */
    private void addMissingAssessments() {
        transactionTemplate.executeWithoutResult(tx -> tutorProfileRepository.findAllWithUser().stream()
                .filter(p -> p.isVerified() && p.getUser().getEmail().endsWith(DOMAIN))
                .forEach(p -> addSampleAssessment(p, p.getUser().getCreatedAt())));
    }

    @Override
    public void run(ApplicationArguments args) {
        if (userRepository.countByRole(UserRole.STUDENT) + userRepository.countByRole(UserRole.TUTOR) > 0) {
            log.info("Dev seed skipped: the database already has users.");
            addMissingAssessments();
            return;
        }
        try {
            transactionTemplate.executeWithoutResult(tx -> seed());
            log.info("Dev seed complete: {} tutors, {} students, {} sessions, {} reviews, {} top-ups, {} withdrawals.",
                    counts.getOrDefault("tutors", 0), counts.getOrDefault("students", 0),
                    counts.getOrDefault("sessions", 0), counts.getOrDefault("reviews", 0),
                    counts.getOrDefault("topUps", 0), counts.getOrDefault("withdrawals", 0));
            log.info("Dev seed accounts all use the password {} — e.g. {} (featured tutor), {} (tutor), "
                    + "{} (student), {} (tutor awaiting vetting).", PASSWORD,
                    email("Brian Ssemakula"), email("Sarah Nakato"), email("Amina Nalubega"),
                    email("Patricia Akello"));
        } catch (RuntimeException ex) {
            log.error("Dev seed failed and was rolled back; the database is unchanged.", ex);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ── data ─────────────────────────────────────────────────────────────────

    private record TutorSeed(String name, String bio, List<String> subjects, long rate, String location,
            Integer years, List<String> days, String start, String end, int weight, int joinedDaysAgo) {
    }

    private record StudentSeed(String name, String phone) {
    }

    private static final List<String> WEEKDAYS = List.of("Monday", "Tuesday", "Wednesday", "Thursday", "Friday");

    private static final List<TutorSeed> VERIFIED = List.of(
            new TutorSeed("Brian Ssemakula",
                    "Final-year BSc Mathematics student at Makerere. I break down Calculus I & II, Linear "
                            + "Algebra and Statistics into small, exam-focused steps, with past papers from the "
                            + "College of Natural Sciences.",
                    List.of("Calculus", "Linear Algebra", "Statistics"), 30_000, "Wandegeya, Kampala", 4,
                    List.of("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"), "16:00", "20:00",
                    5, 172),
            new TutorSeed("Sarah Nakato",
                    "Pharmacy graduate (Makerere) tutoring Organic and Biochemistry. Reaction mechanisms, "
                            + "spectroscopy and lab report writing — I use simple drawings and lots of practice.",
                    List.of("Organic Chemistry", "Biochemistry"), 35_000, "Kikoni, Kampala", 3,
                    List.of("Monday", "Wednesday", "Friday", "Saturday"), "17:00", "21:00", 4, 168),
            new TutorSeed("Ivan Mugisha",
                    "Software engineer and Makerere CoCIS alumnus. I teach Data Structures, Algorithms and "
                            + "Python through small projects, and help with BSCS/BIT coursework and recess prep.",
                    List.of("Data Structures", "Python", "Algorithms"), 40_000, "Ntinda, Kampala", 5,
                    List.of("Tuesday", "Thursday", "Saturday", "Sunday"), "10:00", "16:00", 4, 165),
            new TutorSeed("Grace Atuhaire",
                    "CPA (U) student and MUBS graduate. Financial Accounting, Microeconomics and Business "
                            + "Statistics for first and second years, with ICPAU-style practice questions.",
                    List.of("Financial Accounting", "Microeconomics", "Statistics"), 25_000, "Nakawa, Kampala", 3,
                    WEEKDAYS, "17:00", "20:00", 4, 150),
            new TutorSeed("Daniel Okello",
                    "Physics teacher trainee at Kyambogo University. Mechanics, Electricity & Magnetism and "
                            + "the Calculus you need for them, explained with everyday examples.",
                    List.of("Physics", "Calculus"), 20_000, "Kyambogo, Kampala", 2,
                    List.of("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"), "14:00", "18:00",
                    3, 140),
            new TutorSeed("Esther Namubiru",
                    "Literature and Education student at Uganda Christian University. I help with English "
                            + "Literature texts, essay structure and academic writing for coursework.",
                    List.of("English Literature", "Academic Writing"), 15_000, "Mukono", 2,
                    List.of("Monday", "Wednesday", "Thursday", "Saturday"), "15:00", "19:00", 3, 120),
            new TutorSeed("Joseph Tumwine",
                    "Medical student at Mbarara University of Science and Technology (MUST). Gross Anatomy and "
                            + "Physiology with diagrams, mnemonics and OSCE-style questions.",
                    List.of("Anatomy", "Physiology"), 35_000, "Mbarara", 3,
                    List.of("Tuesday", "Thursday", "Saturday", "Sunday"), "18:00", "21:00", 3, 110));

    private static final List<StudentSeed> STUDENTS = List.of(
            new StudentSeed("Amina Nalubega", "+256772418305"),
            new StudentSeed("Collins Mwesigwa", "+256701552907"),
            new StudentSeed("Faith Achieng", "+256782036114"),
            new StudentSeed("Derrick Kizza", "+256754880213"),
            new StudentSeed("Patience Nabirye", "+256776190452"),
            new StudentSeed("Ronald Opio", "+256703664178"),
            new StudentSeed("Shamim Nansubuga", "+256774205839"),
            new StudentSeed("Timothy Wasswa", "+256750917346"),
            new StudentSeed("Joan Ainembabazi", "+256789341620"),
            new StudentSeed("Allan Lubega", "+256706228471"),
            new StudentSeed("Brenda Auma", "+256771093582"),
            new StudentSeed("Kenneth Ochieng", "+256757614039"),
            new StudentSeed("Mercy Kyomuhendo", "+256784552160"),
            new StudentSeed("Samuel Ssali", "+256709871243"),
            new StudentSeed("Winnie Nakimuli", "+256779320684"),
            new StudentSeed("Edgar Byamukama", "+256752148907"),
            new StudentSeed("Lillian Apio", "+256786705319"),
            new StudentSeed("Hassan Mutebi", "+256704439815"));

    private static final String SUSPENDED_STUDENT = "Hassan Mutebi";
    private static final String DEBT_TUTOR = "Daniel Okello";

    private static final List<String> FIVE_STAR = List.of(
            "Brilliant session — finally understood what my lecturer was saying all semester.",
            "Very patient and well prepared. We went through two past papers and I feel ready.",
            "Explains step by step and checks you understand before moving on. Highly recommend.",
            "Came with notes and practice questions. Worth every shilling.",
            "Super helpful before my coursework deadline. Booking again next week.",
            "Clear, friendly and on time. Made a hard topic feel easy.",
            "Best tutor I have had on campus. Gave me a revision plan for exams too.");
    private static final List<String> FOUR_STAR = List.of(
            "Good session, covered most of what I needed. We ran slightly over time.",
            "Knows the material well. Would like a few more practice questions next time.",
            "Helpful and clear. Network was a bit slow at the start but we caught up.",
            "Solid explanation of the main concepts. Recommended.",
            "Good tutor, a bit fast in places but happy to repeat when asked.");
    private static final List<String> THREE_STAR = List.of(
            "Okay session. Some topics were rushed and we did not finish the past paper.");
    private static final List<String> LOW_STAR = List.of(
            "Arrived 30 minutes late and had not looked at the questions I sent in advance.",
            "Session felt unprepared; most of the time went on topics I already knew.");

    private static final List<String> BOOKING_NOTES = List.of(
            "I have a test next week, can we go through past papers?",
            "Struggling with this topic, please start from the basics.",
            "Can we meet at the main library?",
            "I will bring my lecture notes.",
            "Need help with my coursework questions.",
            "");

    // ── seeding ──────────────────────────────────────────────────────────────

    private enum Outcome {
        COMPLETED, DISPUTED, REJECTED, CANCELLED_REQUEST, CANCELLED_PENALTY, UPCOMING_ACCEPTED, UPCOMING_REQUESTED
    }

    private record Plan(String studentId, String tutorId, String subject, LocalDateTime scheduled, int duration,
            Instant bookedAt, Outcome outcome) {
    }

    private void seed() {
        LocalDateTime now = LocalDateTime.now(zone);

        // Tutors
        List<User> tutors = new ArrayList<>();
        Map<String, Integer> weights = new HashMap<>();
        for (TutorSeed seed : VERIFIED) {
            User tutor = register(seed.name(), UserRole.TUTOR);
            tutor.setBio(seed.bio());
            tutor.setPhone(phone(tutors.size() + 1));
            phones.put(tutor.getId(), tutor.getPhone());
            userRepository.save(tutor);
            TutorProfile profile = tutor.getTutorProfile();
            profile.setSubjects(new LinkedHashSet<>(seed.subjects()));
            profile.setHourlyRate(seed.rate());
            profile.setLocation(seed.location());
            profile.setYearsExperience(seed.years());
            for (String day : seed.days()) {
                AvailabilitySlot slot = new AvailabilitySlot();
                slot.setTutorProfile(profile);
                slot.setDay(day);
                slot.setEnabled(true);
                slot.setStart(seed.start());
                slot.setEnd(seed.end());
                profile.getAvailability().add(slot);
            }
            profile.setVerified(true);
            addSampleAssessment(profile, instant(now.minusDays(seed.joinedDaysAgo()).withHour(12)));
            profile.setFeatured(tutors.isEmpty()); // Brian is the featured tutor
            tutorProfileRepository.save(profile);
            tutor.setCreatedAt(instant(now.minusDays(seed.joinedDaysAgo()).withHour(10)));
            tutors.add(tutor);
            weights.put(tutor.getId(), seed.weight());
        }

        // Tutors still being vetted
        User patricia = register("Patricia Akello", UserRole.TUTOR);
        patricia.getTutorProfile().setSubjects(new LinkedHashSet<>(List.of("Biology")));
        patricia.getTutorProfile().setLocation("Gulu");
        tutorProfileRepository.save(patricia.getTutorProfile());
        patricia.setCreatedAt(instant(now.minusDays(4).withHour(9).withMinute(12)));

        User henry = register("Henry Kato", UserRole.TUTOR);
        henry.setCreatedAt(instant(now.minusHours(20)));

        User moses = register("Moses Byaruhanga", UserRole.TUTOR);
        moses.setBio("I teach maths.");
        moses.setPhone("+256701908264");
        TutorProfile mosesProfile = moses.getTutorProfile();
        mosesProfile.setSubjects(new LinkedHashSet<>(List.of("Mathematics", "Statistics")));
        mosesProfile.setHourlyRate(18_000);
        mosesProfile.setLocation("Kansanga, Kampala");
        mosesProfile.setYearsExperience(1);
        mosesProfile.setVettingNote("Please add your weekly availability and expand your bio: tell students "
                + "which course units you can teach (for example MTH 1101) and how you explain them.");
        mosesProfile.setVettingNoteAt(instant(now.minusDays(2).withHour(11).withMinute(40)));
        tutorProfileRepository.save(mosesProfile);
        moses.setCreatedAt(instant(now.minusDays(9).withHour(14)));
        counts.put("tutors", tutors.size() + 3);

        // Students
        List<User> students = new ArrayList<>();
        for (StudentSeed seed : STUDENTS) {
            User student = register(seed.name(), UserRole.STUDENT);
            student.setPhone(seed.phone());
            phones.put(student.getId(), seed.phone());
            students.add(student);
        }
        counts.put("students", students.size());
        User suspended = students.stream().filter(s -> s.getFullName().equals(SUSPENDED_STUDENT)).findFirst()
                .orElseThrow();
        User debtTutor = tutors.stream().filter(t -> t.getFullName().equals(DEBT_TUTOR)).findFirst().orElseThrow();

        // ── plan ~49 past sessions, denser in recent weeks (a growing platform) ──
        List<Plan> past = new ArrayList<>();
        int attempts = 0;
        while (past.size() < 49 && attempts++ < 2000) {
            int daysAgo = 2 + (int) Math.round(148 * Math.pow(random.nextDouble(), 1.2));
            User tutor = weighted(tutors, weights);
            User student = students.get(random.nextInt(students.size()));
            if (tutor == debtTutor && daysAgo < 6) continue;
            if (student == suspended && daysAgo < 10) continue;
            TutorProfile profile = tutor.getTutorProfile();
            LocalDate date = now.toLocalDate().minusDays(daysAgo);
            List<String> times = List.of();
            for (int i = 0; i < 7 && times.isEmpty(); i++) {
                times = Scheduling.forDay(profile.getAvailability(), Scheduling.weekdayForDate(date));
                if (times.isEmpty()) date = date.minusDays(1);
            }
            if (times.isEmpty()) continue;
            LocalDateTime scheduled = date.atTime(java.time.LocalTime.parse(times.get(random.nextInt(times.size()))));
            if (!scheduled.isBefore(now.minusHours(30))) continue;
            int duration = List.of(60, 60, 60, 90, 120).get(random.nextInt(5));
            if (!reserve(tutor.getId(), student.getId(), scheduled, duration)) continue;
            String subject = pick(new ArrayList<>(profile.getSubjects()));
            int leadDays = 1 + random.nextInt(4);
            Instant bookedAt = instant(scheduled.minusDays(leadDays).withHour(8 + random.nextInt(12))
                    .withMinute(random.nextInt(60)));
            past.add(new Plan(student.getId(), tutor.getId(), subject, scheduled, duration, bookedAt,
                    Outcome.COMPLETED));
        }
        past.sort(Comparator.comparing(Plan::scheduled));
        assignOutcomes(past, now, suspended.getId());

        // ── upcoming: accepted and pending requests ──
        List<Plan> upcoming = new ArrayList<>();
        List<User> activeStudents = students.stream().filter(s -> s != suspended).toList();
        for (int i = 0; i < 10; i++) {
            boolean accepted = i < 6;
            for (int attempt = 0; attempt < 50; attempt++) {
                User tutor = weighted(tutors, weights);
                User student = activeStudents.get(random.nextInt(activeStudents.size()));
                LocalDate date = now.toLocalDate().plusDays(1 + random.nextInt(12));
                List<String> times = Scheduling.forDay(tutor.getTutorProfile().getAvailability(),
                        Scheduling.weekdayForDate(date));
                if (times.isEmpty()) continue;
                LocalDateTime scheduled = date.atTime(java.time.LocalTime.parse(
                        times.get(random.nextInt(times.size()))));
                if (!reserve(tutor.getId(), student.getId(), scheduled, 60)) continue;
                // Two requests have waited more than a day for the tutor to answer.
                Instant bookedAt = accepted
                        ? instant(now.minusDays(1 + random.nextInt(4)).withHour(9 + random.nextInt(10)))
                        : (i < 8 ? instant(now.minusHours(30 + random.nextInt(40)))
                                : instant(now.minusHours(2 + random.nextInt(6))));
                upcoming.add(new Plan(student.getId(), tutor.getId(),
                        pick(new ArrayList<>(tutor.getTutorProfile().getSubjects())), scheduled, 60, bookedAt,
                        accepted ? Outcome.UPCOMING_ACCEPTED : Outcome.UPCOMING_REQUESTED));
                break;
            }
        }

        // ── execute chronologically, with tutor withdrawals in between ──
        record Event(Instant at, Runnable action) {
        }
        List<Event> events = new ArrayList<>();
        for (Plan plan : past) {
            events.add(new Event(plan.bookedAt(), () -> executePast(plan)));
        }
        for (Plan plan : upcoming) {
            events.add(new Event(plan.bookedAt(), () -> executeUpcoming(plan)));
        }
        User sarah = tutors.get(1);
        User ivan = tutors.get(2);
        events.add(new Event(instant(now.minusDays(58).withHour(18)), () -> withdrawShare(sarah, 0.8, instant(now.minusDays(58).withHour(18)))));
        events.add(new Event(instant(now.minusDays(19).withHour(12)), () -> withdrawShare(ivan, 0.7, instant(now.minusDays(19).withHour(12)))));
        events.add(new Event(instant(now.minusDays(4).withHour(9)), () -> withdrawShare(debtTutor, 1.0, instant(now.minusDays(4).withHour(9)))));
        events.add(new Event(instant(now.minusDays(4).withHour(10)), () -> tutorCancellationWithDebt(
                debtTutor, activeStudents.get(3), now)));
        events.sort(Comparator.comparing(Event::at));
        events.forEach(e -> e.action().run());

        // ── sign-up dates: everyone joined before their first activity ──
        for (User student : students) {
            Instant first = firstActivity.get(student.getId());
            Instant joined = first == null
                    ? instant(now.minusDays(3 + random.nextInt(170)).withHour(8 + random.nextInt(12)))
                    : first.minus(Duration.ofHours(24L * (2 + random.nextInt(18)) + random.nextInt(12)));
            Instant earliest = instant(now.minusDays(178));
            student.setCreatedAt(joined.isBefore(earliest) ? earliest : joined);
            userRepository.save(student);
        }
        for (User tutor : tutors) {
            Instant first = firstActivity.get(tutor.getId());
            if (first != null && !tutor.getCreatedAt().isBefore(first)) {
                tutor.setCreatedAt(first.minus(Duration.ofDays(3)));
            }
            userRepository.save(tutor);
        }
        userRepository.saveAll(List.of(patricia, henry, moses));

        // ── one suspended student (no audit entry: that is reserved for real admin actions) ──
        suspended.setSuspended(true);
        suspended.setSuspendedReason("Repeatedly asked tutors to be paid in cash outside the platform "
                + "after booking through Tutor UG.");
        suspended.setSuspendedAt(instant(now.minusDays(6).withHour(15)));
        userRepository.save(suspended);
    }

    /** Spreads outcomes: two recent disputes, a few rejections and cancellations, the rest completed. */
    private void assignOutcomes(List<Plan> past, LocalDateTime now, String suspendedId) {
        List<Integer> recent = new ArrayList<>();
        for (int i = past.size() - 1; i >= 0 && recent.size() < 2; i--) {
            Plan p = past.get(i);
            if (p.scheduled().isAfter(now.minusDays(12)) && p.scheduled().isBefore(now.minusDays(2))
                    && !p.studentId().equals(suspendedId)) {
                recent.add(i);
            }
        }
        for (int i : recent) past.set(i, with(past.get(i), Outcome.DISPUTED));
        List<Outcome> others = List.of(Outcome.REJECTED, Outcome.REJECTED, Outcome.REJECTED,
                Outcome.CANCELLED_REQUEST, Outcome.CANCELLED_REQUEST,
                Outcome.CANCELLED_PENALTY, Outcome.CANCELLED_PENALTY);
        int placed = 0;
        int guard = 0;
        while (placed < others.size() && guard++ < 500) {
            int i = random.nextInt(past.size());
            if (past.get(i).outcome() != Outcome.COMPLETED) continue;
            past.set(i, with(past.get(i), others.get(placed++)));
        }
    }

    private static Plan with(Plan p, Outcome outcome) {
        Instant bookedAt = outcome == Outcome.CANCELLED_PENALTY
                // Penalty cancellations happen a day or more ahead, so book earlier.
                ? p.scheduled().minusDays(4).atZone(ZoneId.of("Africa/Kampala")).toInstant()
                : p.bookedAt();
        return new Plan(p.studentId(), p.tutorId(), p.subject(), p.scheduled(), p.duration(), bookedAt, outcome);
    }

    private void executePast(Plan plan) {
        User student = userRepository.findById(plan.studentId()).orElseThrow();
        User tutor = userRepository.findById(plan.tutorId()).orElseThrow();
        long fee = fee(tutor, plan.duration());
        ensureFunds(student, fee, plan.bookedAt().minus(Duration.ofMinutes(20 + random.nextInt(600))));
        touch(student, plan.bookedAt());
        touch(tutor, plan.bookedAt());

        LocalDateTime staging = stagingSlot(tutor);
        String id = as(student, () -> sessionService.create(new CreateSessionRequest(tutor.getId(),
                plan.subject(), staging.toString(), blankToNull(pick(BOOKING_NOTES)), plan.duration())).id());
        counts.merge("sessions", 1, Integer::sum);

        Instant acceptedAt = plan.bookedAt().plus(Duration.ofMinutes(30 + random.nextInt(300)));
        Instant end = instant(plan.scheduled().plusMinutes(plan.duration()));
        Instant resolvedAt;
        switch (plan.outcome()) {
            case COMPLETED -> {
                as(tutor, () -> sessionService.updateStatus(id, "ACCEPTED", null, null));
                moveTo(id, plan.scheduled());
                as(tutor, () -> sessionService.updateStatus(id, "COMPLETED", null, null));
                as(student, () -> sessionService.updateStatus(id, "COMPLETED", null, null));
                resolvedAt = end.plus(Duration.ofMinutes(20 + random.nextInt(240)));
                TutoringSession s = sessionRepository.findById(id).orElseThrow();
                s.setTutorConfirmedAt(end.plus(Duration.ofMinutes(5 + random.nextInt(15))));
                s.setStudentConfirmedAt(resolvedAt);
                if (random.nextInt(100) < 88) {
                    review(student, id, resolvedAt.plus(Duration.ofMinutes(10 + random.nextInt(600))));
                }
            }
            case DISPUTED -> {
                as(tutor, () -> sessionService.updateStatus(id, "ACCEPTED", null, null));
                moveTo(id, plan.scheduled());
                List<Instant> times = List.of(
                        instant(plan.scheduled().minusHours(20)),
                        instant(plan.scheduled().minusHours(19)),
                        instant(plan.scheduled().plusMinutes(25)),
                        end.plus(Duration.ofMinutes(10)));
                List<String> messageIds = new ArrayList<>();
                messageIds.add(as(student, () -> sessionService.sendMessage(id,
                        "Hi, looking forward to tomorrow. Shall we meet at the main library, level 2?")).id());
                messageIds.add(as(tutor, () -> sessionService.sendMessage(id,
                        "Yes, see you there. Bring the questions you are stuck on.")).id());
                messageIds.add(as(student, () -> sessionService.sendMessage(id,
                        "I am here at the library. Are you coming? It is already 25 minutes past.")).id());
                messageIds.add(as(tutor, () -> sessionService.sendMessage(id,
                        "Sorry, I got held up in traffic at Wandegeya. We covered the main topics by phone.")).id());
                for (int i = 0; i < messageIds.size(); i++) {
                    Instant at = times.get(i);
                    messageRepository.findById(messageIds.get(i)).ifPresent(m -> m.setCreatedAt(at));
                }
                boolean first = counts.merge("disputes", 1, Integer::sum) == 1;
                as(student, () -> sessionService.raiseDispute(id, first
                        ? "The tutor arrived 40 minutes late and the session was cut short, but I was charged "
                                + "the full fee. I would like a refund."
                        : "The tutor never showed up at the agreed place and only called me briefly. "
                                + "This was not the session I paid for."));
                resolvedAt = end.plus(Duration.ofHours(2));
            }
            case REJECTED -> {
                as(tutor, () -> sessionService.updateStatus(id, "REJECTED", null, null));
                moveTo(id, plan.scheduled());
                resolvedAt = acceptedAt;
            }
            case CANCELLED_REQUEST -> {
                as(student, () -> sessionService.updateStatus(id, "CANCELLED",
                        "My coursework deadline was moved to the same day.", "SCHEDULING_CONFLICT"));
                moveTo(id, plan.scheduled());
                resolvedAt = acceptedAt;
            }
            case CANCELLED_PENALTY -> {
                as(tutor, () -> sessionService.updateStatus(id, "ACCEPTED", null, null));
                as(student, () -> sessionService.updateStatus(id, "CANCELLED",
                        "I am unwell and cannot make it.", "ILLNESS"));
                moveTo(id, plan.scheduled());
                resolvedAt = instant(plan.scheduled().minusHours(30));
            }
            default -> throw new IllegalStateException();
        }
        backdate(id, plan.bookedAt(), resolvedAt);
    }

    private void executeUpcoming(Plan plan) {
        User student = userRepository.findById(plan.studentId()).orElseThrow();
        User tutor = userRepository.findById(plan.tutorId()).orElseThrow();
        long fee = fee(tutor, plan.duration());
        ensureFunds(student, fee, plan.bookedAt().minus(Duration.ofMinutes(30)));
        touch(student, plan.bookedAt());
        String id = as(student, () -> sessionService.create(new CreateSessionRequest(tutor.getId(),
                plan.subject(), plan.scheduled().toString(), blankToNull(pick(BOOKING_NOTES)),
                plan.duration())).id());
        counts.merge("sessions", 1, Integer::sum);
        Instant updated = plan.bookedAt();
        if (plan.outcome() == Outcome.UPCOMING_ACCEPTED) {
            as(tutor, () -> sessionService.updateStatus(id, "ACCEPTED", null, null));
            updated = plan.bookedAt().plus(Duration.ofHours(2));
        }
        backdate(id, plan.bookedAt(), updated);
    }

    /** A tutor with an empty wallet cancels an accepted booking: the penalty becomes a debt. */
    private void tutorCancellationWithDebt(User tutor, User student, LocalDateTime now) {
        LocalDateTime scheduled = null;
        for (int d = 5; d < 20 && scheduled == null; d++) {
            LocalDate date = now.toLocalDate().plusDays(d);
            List<String> times = Scheduling.forDay(tutor.getTutorProfile().getAvailability(),
                    Scheduling.weekdayForDate(date));
            for (String time : times) {
                LocalDateTime candidate = date.atTime(java.time.LocalTime.parse(time));
                if (reserve(tutor.getId(), student.getId(), candidate, 60)) {
                    scheduled = candidate;
                    break;
                }
            }
        }
        if (scheduled == null) return;
        Instant bookedAt = instant(now.minusDays(4).withHour(10).withMinute(15));
        ensureFunds(student, fee(tutor, 60), bookedAt.minus(Duration.ofHours(1)));
        String when = scheduled.toString();
        String id = as(student, () -> sessionService.create(new CreateSessionRequest(tutor.getId(),
                "Physics", when, "Revision for the mechanics test, please.", 60)).id());
        counts.merge("sessions", 1, Integer::sum);
        as(tutor, () -> sessionService.updateStatus(id, "ACCEPTED", null, null));
        as(tutor, () -> sessionService.updateStatus(id, "CANCELLED",
                "Family emergency upcountry, I will be away that week.", "EMERGENCY"));
        backdate(id, bookedAt, instant(now.minusDays(3).withHour(8).withMinute(5)));
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private User register(String name, UserRole role) {
        String id = authService.register(new RegisterRequest(name, email(name), PASSWORD, role)).userId();
        return userRepository.findById(id).orElseThrow();
    }

    private static String email(String name) {
        return name.toLowerCase(Locale.ROOT).replace(' ', '.') + DOMAIN;
    }

    private static String phone(int n) {
        return String.format("+25677%07d", 3_104_000 + n * 7_919);
    }

    /** Runs a service call as the given user (the services read the caller from the security context). */
    private <T> T as(User user, Supplier<T> action) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                user.getId(), null, List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name()))));
        try {
            return action.get();
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private void ensureFunds(User student, long fee, Instant at) {
        Wallet wallet = walletService.getOrCreate(student.getId());
        if (wallet.getAvailableBalance() >= fee) return;
        long needed = fee - wallet.getAvailableBalance();
        long amount = List.of(50_000L, 80_000L, 100_000L, 150_000L, 200_000L).stream()
                .filter(a -> a >= needed + random.nextInt(3) * 20_000L).findFirst().orElse(250_000L);
        MobileNetwork network = phones.getOrDefault(student.getId(), "+25677").startsWith("+25670")
                || phones.getOrDefault(student.getId(), "+25677").startsWith("+25675")
                ? MobileNetwork.AIRTEL : MobileNetwork.MTN;
        as(student, () -> walletService.topUp(new MobileMoneyRequest((double) amount,
                phones.getOrDefault(student.getId(), "+256772000000"), network, null)));
        latestOfType(student.getId(), WalletTransactionType.TOP_UP).setCreatedAt(at);
        touch(student, at);
        counts.merge("topUps", 1, Integer::sum);
    }

    private void withdrawShare(User tutor, double share, Instant at) {
        Wallet wallet = walletService.getOrCreate(tutor.getId());
        long amount = share >= 1.0 ? wallet.getAvailableBalance()
                : (long) (wallet.getAvailableBalance() * share) / 10_000L * 10_000L;
        if (amount < 1_000) return;
        as(tutor, () -> walletService.withdraw(new MobileMoneyRequest((double) amount,
                phones.get(tutor.getId()), MobileNetwork.MTN, null)));
        latestOfType(tutor.getId(), WalletTransactionType.WITHDRAWAL).setCreatedAt(at);
        counts.merge("withdrawals", 1, Integer::sum);
    }

    private WalletTransaction latestOfType(String userId, WalletTransactionType type) {
        return transactionRepository.findByUser_IdOrderByCreatedAtDesc(userId).stream()
                .filter(t -> t.getType() == type)
                .findFirst()
                .orElseThrow();
    }

    private void review(User student, String sessionId, Instant at) {
        int roll = random.nextInt(100);
        int nth = counts.getOrDefault("reviews", 0);
        int rating;
        String comment;
        if (nth == 9 || nth == 24) {
            // Two genuinely unhappy students, for the moderation queue.
            rating = nth == 9 ? 2 : 1;
            comment = LOW_STAR.get(nth == 9 ? 0 : 1);
        } else if (roll < 6) {
            rating = 3;
            comment = pick(THREE_STAR);
        } else if (roll < 35) {
            rating = 4;
            comment = pick(FOUR_STAR);
        } else {
            rating = 5;
            comment = pick(FIVE_STAR);
        }
        String reviewId = as(student, () -> reviewService.create(sessionId,
                new CreateReviewRequest(rating, comment)).id());
        reviewRepository.findById(reviewId).ifPresent(r -> r.setCreatedAt(at));
        counts.merge("reviews", 1, Integer::sum);
    }

    /** Moves a just-booked session from its staging slot to its real (past) date. */
    private void moveTo(String sessionId, LocalDateTime scheduled) {
        TutoringSession session = sessionRepository.findById(sessionId).orElseThrow();
        session.setScheduledAt(scheduled);
        sessionRepository.saveAndFlush(session);
    }

    /** Re-times the session and everything it produced so the history reads naturally. */
    private void backdate(String sessionId, Instant bookedAt, Instant resolvedAt) {
        TutoringSession session = sessionRepository.findById(sessionId).orElseThrow();
        session.setCreatedAt(bookedAt);
        session.setUpdatedAt(resolvedAt);
        if (session.getDisputedAt() != null) session.setDisputedAt(resolvedAt);
        escrowRepository.findById(sessionId).ifPresent(e -> e.setCreatedAt(bookedAt));
        List<WalletTransaction> rows = transactionRepository.findBySessionId(sessionId);
        int i = 0;
        for (WalletTransaction row : rows) {
            row.setCreatedAt(row.getType() == WalletTransactionType.SESSION_PAYMENT
                    ? bookedAt
                    : resolvedAt.plusSeconds(i++));
        }
        touch(session.getTutor(), bookedAt);
    }

    private void touch(User user, Instant at) {
        firstActivity.merge(user.getId(), at, (a, b) -> a.isBefore(b) ? a : b);
    }

    /** True (and remembered) when neither the tutor nor the student is busy in that window. */
    private boolean reserve(String tutorId, String studentId, LocalDateTime start, int duration) {
        List<String> keys = new ArrayList<>();
        for (LocalDateTime t = start; t.isBefore(start.plusMinutes(duration)); t = t.plusMinutes(30)) {
            keys.add(tutorId + "@" + t);
            keys.add(studentId + "@" + t);
        }
        if (keys.stream().anyMatch(busy::contains)) return false;
        busy.addAll(keys);
        return true;
    }

    /** A bookable slot ~10 months out where past sessions are briefly booked before being moved. */
    private LocalDateTime stagingSlot(User tutor) {
        LocalDate date = LocalDate.now(zone).plusDays(300);
        for (int i = 0; i < 7; i++, date = date.plusDays(1)) {
            List<String> times = Scheduling.forDay(tutor.getTutorProfile().getAvailability(),
                    Scheduling.weekdayForDate(date));
            if (!times.isEmpty()) return date.atTime(java.time.LocalTime.parse(times.get(0)));
        }
        throw new IllegalStateException("Tutor has no availability: " + tutor.getFullName());
    }

    private static long fee(User tutor, int durationMinutes) {
        return Math.round(tutor.getTutorProfile().getHourlyRate() * durationMinutes / 60.0);
    }

    private User weighted(List<User> users, Map<String, Integer> weights) {
        int total = users.stream().mapToInt(u -> weights.getOrDefault(u.getId(), 1)).sum();
        int roll = random.nextInt(total);
        for (User user : users) {
            roll -= weights.getOrDefault(user.getId(), 1);
            if (roll < 0) return user;
        }
        return users.get(users.size() - 1);
    }

    private <T> T pick(List<T> values) {
        return values.get(random.nextInt(values.size()));
    }

    private Instant instant(LocalDateTime dateTime) {
        return dateTime.truncatedTo(ChronoUnit.SECONDS).atZone(zone).toInstant();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
