import { DEMO_MODE } from '@/app/config';
import type { Services } from './types';

import * as realAdmin from './api/admin.service';
import * as realAnnouncements from './api/announcements.service';
import * as realAssessments from './api/assessments.service';
import * as realAuth from './api/auth.service';
import * as realReviews from './api/reviews.service';
import * as realSessions from './api/sessions.service';
import * as realTutors from './api/tutors.service';
import * as realUsers from './api/users.service';
import * as realWallet from './api/wallet.service';

import { demoServices } from './demo';

/**
 * The single entry point the UI talks to.
 *
 * In demo mode the mock services are used and every screen shows a demo
 * banner so nobody mistakes sample data for real database records. Turning
 * `VITE_DEMO_MODE` off swaps in the live Spring Boot services — no component
 * changes are required.
 *
 * `DEMO_MODE` is a build-time constant (see `__DEMO_MODE__` in
 * vite.config.ts), so a live build folds this ternary and tree-shakes the
 * demo services and their sample data out of the bundle entirely.
 */

const liveServices: Services = {
  admin: realAdmin,
  announcements: realAnnouncements,
  assessments: realAssessments,
  auth: realAuth,
  tutors: realTutors,
  sessions: realSessions,
  reviews: realReviews,
  users: realUsers,
  wallet: realWallet,
};

export const services: Services = DEMO_MODE ? demoServices : liveServices;

export const isDemoMode = DEMO_MODE;

export type { Services };
