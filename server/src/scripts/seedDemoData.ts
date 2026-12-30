import 'dotenv/config';
import { closeDatabaseConnection } from '../config/database.ts';
import {
  getDemoDataCounts,
  seedDemoAcademicData,
  seedDemoStudentAccounts,
} from '../services/demo/academicDemoStore.ts';
import { DEMO_STUDENT_PROFILES } from '../services/demo/demoAcademicData.ts';

function getCliArgValue(prefix: string): string | undefined {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : undefined;
}

async function run(): Promise<void> {
  const academicReport = await seedDemoAcademicData();
  console.log('[seed:demo] Storage mode:', academicReport.storageMode);
  console.log('[seed:demo] Academic DEMO DATA inserted:', academicReport.inserted);
  console.log('[seed:demo] Academic DEMO DATA skipped (already existed):', academicReport.skippedExisting);

  const demoPassword =
    process.env.DEMO_STUDENT_PASSWORD?.trim() || getCliArgValue('--password=');
  const resetDemoPasswords = process.argv.includes('--reset-demo-passwords');

  if (demoPassword) {
    const accountReport = await seedDemoStudentAccounts({
      password: demoPassword,
      resetExistingDemoPasswords: resetDemoPasswords,
    });
    console.log('[seed:demo] Demo student accounts created:', accountReport.created.length);
    console.log('[seed:demo] Demo student accounts skipped:', accountReport.skippedExisting.length);
    if (accountReport.resetPasswords.length > 0) {
      console.log('[seed:demo] Demo passwords rotated:', accountReport.resetPasswords.length);
    }
    if (accountReport.blockedRealAccounts.length > 0) {
      console.warn('[seed:demo] Skipped non-demo real accounts:', accountReport.blockedRealAccounts);
    }
  } else {
    console.log(
      '[seed:demo] DEMO_STUDENT_PASSWORD not provided — demo student accounts were not created/modified.',
    );
    console.log(
      '[seed:demo] To create demo login accounts securely, run: DEMO_STUDENT_PASSWORD="<strong-password>" npm run seed:demo',
    );
  }

  const counts = await getDemoDataCounts();
  console.log('[seed:demo] Totals:', {
    courses: counts.courses,
    semesters: counts.semesters,
    subjects: counts.subjects,
    timetables: counts.timetables,
    demoNotices: counts.demoNotices,
    demoAccountsProvisioned: counts.demoAccountsProvisioned,
  });
  console.log('[seed:demo] Available demo profiles (emails only, no passwords printed):');
  for (const profile of DEMO_STUDENT_PROFILES) {
    console.log(`  - ${profile.fullName} | ${profile.course} Sem ${profile.semester} | ${profile.email}`);
  }
}

try {
  await run();
} finally {
  await closeDatabaseConnection();
}
