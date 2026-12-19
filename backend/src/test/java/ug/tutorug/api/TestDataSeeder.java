package ug.tutorug.api;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import ug.tutorug.api.domain.AvailabilitySlot;
import ug.tutorug.api.domain.Review;
import ug.tutorug.api.domain.SessionStatus;
import ug.tutorug.api.domain.TutorProfile;
import ug.tutorug.api.domain.TutoringSession;
import ug.tutorug.api.domain.User;
import ug.tutorug.api.domain.UserRole;
import ug.tutorug.api.domain.Wallet;
import ug.tutorug.api.repository.ReviewRepository;
import ug.tutorug.api.repository.SessionRepository;
import ug.tutorug.api.repository.TutorProfileRepository;
import ug.tutorug.api.repository.UserRepository;
import ug.tutorug.api.repository.WalletRepository;
import ug.tutorug.api.service.WalletService;

/**
 * Test-only fixture that prepares the accounts and sessions exercised by the
 * integration tests. Production startup no longer seeds any data.
 */
@TestConfiguration
public class TestDataSeeder {

    @Bean
    CommandLineRunner seedTestData(
            UserRepository userRepository,
            TutorProfileRepository tutorProfileRepository,
            SessionRepository sessionRepository,
            ReviewRepository reviewRepository,
            WalletRepository walletRepository,
            WalletService walletService,
            PasswordEncoder passwordEncoder) {
        return new Seeder(userRepository, tutorProfileRepository, sessionRepository,
                reviewRepository, walletRepository, walletService, passwordEncoder);
    }

    public static class Seeder implements CommandLineRunner {

        private static final String PASSWORD = "Demo1234";

        private final UserRepository userRepository;
        private final TutorProfileRepository tutorProfileRepository;
        private final SessionRepository sessionRepository;
        private final ReviewRepository reviewRepository;
        private final WalletRepository walletRepository;
        private final WalletService walletService;
        private final PasswordEncoder passwordEncoder;

        public Seeder(
                UserRepository userRepository,
                TutorProfileRepository tutorProfileRepository,
                SessionRepository sessionRepository,
                ReviewRepository reviewRepository,
                WalletRepository walletRepository,
                WalletService walletService,
                PasswordEncoder passwordEncoder) {
            this.userRepository = userRepository;
            this.tutorProfileRepository = tutorProfileRepository;
            this.sessionRepository = sessionRepository;
            this.reviewRepository = reviewRepository;
            this.walletRepository = walletRepository;
            this.walletService = walletService;
            this.passwordEncoder = passwordEncoder;
        }

        @Override
        @Transactional
        public void run(String... args) {
            if (userRepository.count() > 0) {
                return;
            }

            User mary = createUser("Mary Namutebi", "mary.demo@tutorug.ug", UserRole.STUDENT);

            User sarah = createTutor("Sarah Namutebi", "sarah.demo@tutorug.ug",
                    List.of("Mathematics", "Physics"), 40_000, "Kampala", 2, 4.8);
            User brian = createTutor("Brian Odong", "brian.demo@tutorug.ug",
                    List.of("Chemistry", "Biology"), 35_000, "Kampala", 2, 4.6);
            User grace = createTutor("Grace Nakimera", "grace.demo@tutorug.ug",
                    List.of("English", "Literature"), 30_000, "Kampala", 3, 4.9);
            createTutor("Isaac Mugisha", "isaac.demo@tutorug.ug",
                    List.of("Computer Science", "Mathematics"), 55_000, "Kampala", 3, 4.7);
            createTutor("Juliet Achieng", "juliet.demo@tutorug.ug",
                    List.of("Economics", "Statistics"), 45_000, "Kampala", 2, 4.4);
            createTutor("Peter Wasswa", "peter.demo@tutorug.ug",
                    List.of("Mathematics", "Chemistry"), 30_000, "Entebbe", 4, 4.5);

            Wallet maryWallet = walletService.getOrCreate(mary.getId());
            maryWallet.setAvailableBalance(500_000);
            walletRepository.save(maryWallet);

            LocalDateTime now = LocalDateTime.now();

            TutoringSession completed = createSession(mary, sarah, "Mathematics",
                    now.minusDays(6).withHour(14).withMinute(0).withSecond(0).withNano(0),
                    "Struggling with integration by parts.", 40_000, SessionStatus.ACCEPTED);
            completed.setStudentConfirmedAt(Instant.now().minusSeconds(60 * 60 * 24 * 6L));
            completed.setTutorConfirmedAt(Instant.now().minusSeconds(60 * 60 * 24 * 6L));
            completed.setStatus(SessionStatus.COMPLETED);
            sessionRepository.save(completed);
            walletService.holdSessionFunds(completed);
            walletService.releaseSessionEarnings(completed);

            Review review = new Review();
            review.setSession(completed);
            review.setTutor(sarah);
            review.setStudent(mary);
            review.setRating(5);
            review.setComment("Sarah explained integration by parts so clearly. Booked again!");
            review.setCreatedAt(Instant.now().minusSeconds(60 * 60 * 24 * 5L));
            reviewRepository.save(review);
            completed.setHasReview(true);
            completed.setReviewId(review.getId());
            sessionRepository.save(completed);

            TutorProfile sarahProfile = sarah.getTutorProfile();
            sarahProfile.setReviewCount(1);
            sarahProfile.setRating(5.0);
            sarahProfile.setSessionCount(1);
            tutorProfileRepository.save(sarahProfile);

            TutoringSession accepted = createSession(mary, brian, "Biology",
                    now.plusDays(2).withHour(10).withMinute(0).withSecond(0).withNano(0),
                    "Preparing for the end-of-term test on cell division.", 35_000,
                    SessionStatus.ACCEPTED);
            walletService.holdSessionFunds(accepted);

            TutoringSession requested = createSession(mary, grace, "English",
                    now.plusDays(3).withHour(12).withMinute(0).withSecond(0).withNano(0),
                    "Would like help structuring my essay.", 30_000, SessionStatus.REQUESTED);
            walletService.holdSessionFunds(requested);
        }

        private User createUser(String fullName, String email, UserRole role) {
            User user = new User();
            user.setFullName(fullName);
            user.setEmail(email.toLowerCase());
            user.setPasswordHash(passwordEncoder.encode(PASSWORD));
            user.setRole(role);
            user.setPhone("+256 772 445 019");
            userRepository.save(user);
            walletService.getOrCreate(user.getId());
            return user;
        }

        private User createTutor(
                String fullName,
                String email,
                List<String> subjects,
                long hourlyRate,
                String location,
                int yearsExperience,
                double rating) {
            User user = createUser(fullName, email, UserRole.TUTOR);
            user.setBio(fullName.split(" ")[0]
                    + " tutors " + String.join(" and ", subjects) + " in " + location + ".");
            userRepository.save(user);

            TutorProfile profile = new TutorProfile();
            profile.setUser(user);
            profile.getSubjects().addAll(subjects);
            profile.setHourlyRate(hourlyRate);
            profile.setLocation(location);
            profile.setYearsExperience(yearsExperience);
            profile.setRating(rating);
            profile.setReviewCount(0);
            profile.setSessionCount(0);
            profile.setVerified(true);
            subjects.forEach(s -> profile.getAssessedUnits().add(
                    new ug.tutorug.api.domain.AssessedUnit(s, 80, java.time.Instant.now(), true)));

            for (DayOfWeek day : List.of(DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY,
                    DayOfWeek.THURSDAY, DayOfWeek.FRIDAY)) {
                profile.getAvailability().add(slot(profile, day, "09:00", "17:00"));
            }
            profile.getAvailability().add(slot(profile, DayOfWeek.SATURDAY, "10:00", "13:00"));

            tutorProfileRepository.save(profile);
            user.setTutorProfile(profile);
            return user;
        }

        private AvailabilitySlot slot(TutorProfile profile, DayOfWeek day, String start, String end) {
            AvailabilitySlot slot = new AvailabilitySlot();
            slot.setTutorProfile(profile);
            slot.setDay(day.getDisplayName(TextStyle.FULL, Locale.ENGLISH));
            slot.setEnabled(true);
            slot.setStart(start);
            slot.setEnd(end);
            return slot;
        }

        private TutoringSession createSession(
                User student,
                User tutor,
                String subject,
                LocalDateTime scheduledAt,
                String message,
                long fee,
                SessionStatus status) {
            TutoringSession session = new TutoringSession();
            session.setStudent(student);
            session.setTutor(tutor);
            session.setSubject(subject);
            session.setScheduledAt(scheduledAt);
            session.setDurationMinutes(60);
            session.setStatus(status);
            session.setMessage(message);
            session.setFee(fee);
            session.setCreatedAt(Instant.now());
            session.setUpdatedAt(Instant.now());
            return sessionRepository.save(session);
        }
    }
}
