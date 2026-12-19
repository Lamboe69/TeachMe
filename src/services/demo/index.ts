import type { Services } from '../types';
import * as demoAdmin from './admin.service';
import * as demoAnnouncements from './announcements.service';
import * as demoAssessments from './assessments.service';
import * as demoAuth from './auth.service';
import * as demoReviews from './reviews.service';
import * as demoSessions from './sessions.service';
import * as demoTutors from './tutors.service';
import * as demoUsers from './users.service';
import * as demoWallet from './wallet.service';

/** In-browser mock services backing demo mode. Never bundled in live builds. */
export const demoServices: Services = {
  admin: demoAdmin,
  announcements: demoAnnouncements,
  assessments: demoAssessments,
  auth: demoAuth,
  tutors: demoTutors,
  sessions: demoSessions,
  reviews: demoReviews,
  users: demoUsers,
  wallet: demoWallet,
};
