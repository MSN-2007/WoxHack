/**
 * Seed: Musi River flooding, Hyderabad.
 *
 * Creates a realistic scenario so the control room, analytics and maps look
 * alive from the first click: ~40 people along the river corridor with a
 * believable spread of vulnerabilities, 15 volunteers (2 with boats), 5 shelters,
 * the "Musi River Flood Zone" and a mix of open and resolved help requests with
 * full timelines. Run with `npm run seed` (it wipes existing data).
 */
import bcrypt from 'bcryptjs';
import { prisma } from './client';
import type { GeoPolygon, Language, MedicalDependency, Mobility, RequestSource, RequestStatus, Skill, VehicleType } from '@shared/types';
import { pointInPolygon, haversineKm, etaMinutes } from '@shared/geo';
import { computePriority, computeVulnerability, type VulnerabilityInput } from '../engine/priority';

const now = Date.now();
const minutesAgo = (m: number) => new Date(now - m * 60_000);

/** Deterministic jitter so every seed run produces the same map. */
let seed = 42;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const jitter = (spread = 0.0045) => (rand() - 0.5) * 2 * spread;

const LOCALITIES: Record<string, [number, number]> = {
  Chaderghat: [17.378, 78.488],
  Malakpet: [17.373, 78.4985],
  Moosarambagh: [17.3755, 78.507],
  Amberpet: [17.3905, 78.5165],
  Puranapul: [17.368, 78.462],
  Afzalgunj: [17.3718, 78.4772],
  Kishanbagh: [17.355, 78.4465],
  Golnaka: [17.3835, 78.5035],
  Saidabad: [17.3598, 78.5135],
};

/** The river corridor, west (Kishanbagh) to east (Moosarambagh/Nagole side). [lng, lat] order. */
const MUSI_POLYGON: GeoPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [78.44, 17.378],
      [78.46, 17.38],
      [78.475, 17.382],
      [78.488, 17.3865],
      [78.5, 17.386],
      [78.515, 17.388],
      [78.53, 17.392],
      [78.532, 17.378],
      [78.515, 17.368],
      [78.5, 17.364],
      [78.486, 17.365],
      [78.472, 17.361],
      [78.458, 17.357],
      [78.442, 17.348],
      [78.44, 17.378],
    ],
  ],
};

interface PersonSeed {
  name: string;
  age: number;
  locality: keyof typeof LOCALITIES;
  street: string;
  lang?: Language;
  livesAlone?: boolean;
  mobility?: Mobility;
  med?: MedicalDependency[];
  pregnant?: 1 | 2 | 3;
  kids?: number;
  visual?: boolean;
  hearing?: boolean;
  cognitive?: boolean;
  vehicle?: boolean;
  notes?: string;
  phone?: string;
}

/** Registrant → the people they look after. Index 0 is the demo citizen. */
const FAMILIES: { owner: { name: string; phone: string; lang: Language }; people: PersonSeed[] }[] = [
  {
    owner: { name: 'Ravi Kumar', phone: '9100000001', lang: 'en' },
    people: [
      { name: 'Ravi Kumar', age: 36, locality: 'Chaderghat', street: 'H.No 3-4-112, Near Chaderghat Bridge', lang: 'te', vehicle: false },
      { name: 'Lakshmi Devi', age: 78, locality: 'Chaderghat', street: 'H.No 3-4-112, Near Chaderghat Bridge', lang: 'te', mobility: 'NEEDS_ASSISTANCE', med: ['INSULIN'], notes: 'Mother. Type 2 diabetic, keeps insulin in the fridge.' },
    ],
  },
  { owner: { name: 'Syed Imran', phone: '9100000002', lang: 'hi' }, people: [
    { name: 'Syeda Zubeda Begum', age: 84, locality: 'Puranapul', street: '21-1-455, Puranapul Darwaza', lang: 'hi', livesAlone: true, mobility: 'WHEELCHAIR', med: ['OXYGEN'], notes: 'Home oxygen concentrator; needs a backup cylinder during power cuts.' },
  ] },
  { owner: { name: 'Venkatesh Goud', phone: '9100000003', lang: 'te' }, people: [
    { name: 'Venkatesh Goud', age: 67, locality: 'Moosarambagh', street: '16-2-741, Moosarambagh Main Road', lang: 'te', livesAlone: true, med: ['DIALYSIS'], notes: 'Dialysis Tue/Thu/Sat at Osmania General Hospital.' },
  ] },
  { owner: { name: 'Priya Sharma', phone: '9100000004', lang: 'hi' }, people: [
    { name: 'Priya Sharma', age: 28, locality: 'Malakpet', street: 'Flat 2B, Sai Residency, Old Malakpet', lang: 'hi', pregnant: 3, kids: 1 },
  ] },
  { owner: { name: 'Mohammed Arif', phone: '9100000005', lang: 'hi' }, people: [
    { name: 'Mohammed Arif', age: 34, locality: 'Afzalgunj', street: '22-7-269, Afzalgunj Market', lang: 'hi', kids: 2, notes: 'Twins, 8 months old.' },
    { name: 'Rukhsana Begum', age: 61, locality: 'Afzalgunj', street: '22-7-269, Afzalgunj Market', lang: 'hi', mobility: 'NEEDS_ASSISTANCE' },
  ] },
  { owner: { name: 'Sujatha Rao', phone: '9100000006', lang: 'te' }, people: [
    { name: 'Narasimha Rao', age: 89, locality: 'Kishanbagh', street: '19-3-28/A, Kishanbagh', lang: 'te', livesAlone: true, mobility: 'BEDRIDDEN', hearing: true, notes: 'Bedridden after a stroke. Daughter visits evenings.' },
  ] },
  { owner: { name: 'Anil Yadav', phone: '9100000007', lang: 'te' }, people: [
    { name: 'Anil Yadav', age: 42, locality: 'Golnaka', street: '2-1-563, Golnaka Main Road', lang: 'te', vehicle: true },
    { name: 'Saraswathi Yadav', age: 71, locality: 'Golnaka', street: '2-1-563, Golnaka Main Road', lang: 'te', visual: true, mobility: 'NEEDS_ASSISTANCE' },
  ] },
  { owner: { name: 'Fatima Khan', phone: '9100000008', lang: 'hi' }, people: [
    { name: 'Fatima Khan', age: 24, locality: 'Puranapul', street: '21-2-91, Near Puranapul Bridge', lang: 'hi', pregnant: 2, kids: 1 },
  ] },
  { owner: { name: 'Ramesh Babu', phone: '9100000009', lang: 'te' }, people: [
    { name: 'Ramesh Babu', age: 58, locality: 'Saidabad', street: '17-1-382, Saidabad Colony', lang: 'te', vehicle: true },
  ] },
  { owner: { name: 'Kavitha Reddy', phone: '9100000010', lang: 'te' }, people: [
    { name: 'Kavitha Reddy', age: 31, locality: 'Amberpet', street: '2-3-64/1, Amberpet', lang: 'te', vehicle: true },
    { name: 'Aarav Reddy', age: 3, locality: 'Amberpet', street: '2-3-64/1, Amberpet', lang: 'te', vehicle: true },
  ] },
  { owner: { name: 'Gopal Chary', phone: '9100000011', lang: 'te' }, people: [
    { name: 'Gopal Chary', age: 76, locality: 'Chaderghat', street: '3-3-845, Chaderghat Road', lang: 'te', livesAlone: true, cognitive: true, notes: 'Early dementia; may not answer phone alerts.' },
  ] },
  { owner: { name: 'Sameena Sultana', phone: '9100000012', lang: 'hi' }, people: [
    { name: 'Sameena Sultana', age: 45, locality: 'Malakpet', street: '16-4-12, Malakpet Extension', lang: 'hi', med: ['OTHER'], notes: 'Severe asthma.' },
    { name: 'Abdul Kareem', age: 81, locality: 'Malakpet', street: '16-4-12, Malakpet Extension', lang: 'hi', mobility: 'WHEELCHAIR', med: ['INSULIN'] },
  ] },
  { owner: { name: 'Srinivas Goud', phone: '9100000013', lang: 'te' }, people: [
    { name: 'Srinivas Goud', age: 39, locality: 'Moosarambagh', street: '16-11-20, Moosarambagh', lang: 'te' },
  ] },
  { owner: { name: 'Meena Kumari', phone: '9100000014', lang: 'hi' }, people: [
    { name: 'Meena Kumari', age: 66, locality: 'Afzalgunj', street: '15-8-310, Begum Bazaar Road', lang: 'hi', livesAlone: true, med: ['DIALYSIS'], mobility: 'NEEDS_ASSISTANCE' },
  ] },
  { owner: { name: 'Prakash Naidu', phone: '9100000015', lang: 'te' }, people: [
    { name: 'Prakash Naidu', age: 51, locality: 'Golnaka', street: '2-2-1105, New Nallakunta Road', lang: 'te', vehicle: true },
  ] },
  { owner: { name: 'Shabana Parveen', phone: '9100000016', lang: 'hi' }, people: [
    { name: 'Shabana Parveen', age: 26, locality: 'Kishanbagh', street: '19-2-147, Kishanbagh', lang: 'hi', kids: 1, pregnant: 1 },
  ] },
  { owner: { name: 'Raghavendra Swamy', phone: '9100000017', lang: 'te' }, people: [
    { name: 'Raghavendra Swamy', age: 93, locality: 'Puranapul', street: '21-4-19, Puranapul', lang: 'te', livesAlone: true, mobility: 'BEDRIDDEN', med: ['OXYGEN'], visual: true },
  ] },
  { owner: { name: 'Deepika Jain', phone: '9100000018', lang: 'hi' }, people: [
    { name: 'Deepika Jain', age: 33, locality: 'Saidabad', street: 'Plot 44, Saidabad Colony', lang: 'hi', vehicle: true, kids: 1 },
  ] },
  { owner: { name: 'Yadagiri Mudiraj', phone: '9100000019', lang: 'te' }, people: [
    { name: 'Yadagiri Mudiraj', age: 72, locality: 'Amberpet', street: '6-3-77, Amberpet Village', lang: 'te', livesAlone: true, hearing: true },
  ] },
  { owner: { name: 'Nasreen Fatima', phone: '9100000020', lang: 'hi' }, people: [
    { name: 'Nasreen Fatima', age: 29, locality: 'Chaderghat', street: '3-5-201, Nimboliadda', lang: 'hi', pregnant: 3 },
  ] },
  { owner: { name: 'John Prasad', phone: '9100000021', lang: 'en' }, people: [
    { name: 'John Prasad', age: 47, locality: 'Malakpet', street: '16-6-88, Chanchalguda Road', lang: 'en', vehicle: true },
    { name: 'Mary Prasad', age: 74, locality: 'Malakpet', street: '16-6-88, Chanchalguda Road', lang: 'en', med: ['OTHER'], mobility: 'NEEDS_ASSISTANCE' },
  ] },
  { owner: { name: 'Bhavani Shankar', phone: '9100000022', lang: 'te' }, people: [
    { name: 'Bhavani Shankar', age: 64, locality: 'Moosarambagh', street: '16-9-544, Old Moosarambagh', lang: 'te', mobility: 'WHEELCHAIR' },
  ] },
  { owner: { name: 'Ayesha Siddiqui', phone: '9100000023', lang: 'hi' }, people: [
    { name: 'Ayesha Siddiqui', age: 22, locality: 'Afzalgunj', street: '22-1-50, Afzalgunj', lang: 'hi' },
  ] },
  { owner: { name: 'Krishna Murthy', phone: '9100000024', lang: 'te' }, people: [
    { name: 'Krishna Murthy', age: 80, locality: 'Golnaka', street: '1-9-312, Golnaka', lang: 'te', livesAlone: true, med: ['INSULIN', 'OTHER'] },
  ] },
  { owner: { name: 'Pooja Verma', phone: '9100000025', lang: 'hi' }, people: [
    { name: 'Pooja Verma', age: 30, locality: 'Kishanbagh', street: '19-5-61, Kishanbagh', lang: 'hi', kids: 2 },
  ] },
  { owner: { name: 'Mallesh Kurma', phone: '9100000026', lang: 'te' }, people: [
    { name: 'Mallesh Kurma', age: 55, locality: 'Puranapul', street: '21-3-140, Puranapul', lang: 'te' },
    { name: 'Pochamma Kurma', age: 86, locality: 'Puranapul', street: '21-3-140, Puranapul', lang: 'te', mobility: 'BEDRIDDEN', cognitive: true },
  ] },
  { owner: { name: 'Lalitha Kumari', phone: '9100000027', lang: 'te' }, people: [
    { name: 'Lalitha Kumari', age: 69, locality: 'Saidabad', street: '17-1-191, Saidabad', lang: 'te', livesAlone: true },
  ] },
  { owner: { name: 'Hari Prasad', phone: '9100000028', lang: 'en' }, people: [
    { name: 'Hari Prasad', age: 40, locality: 'Amberpet', street: '2-2-18, Amberpet Main Road', lang: 'en', vehicle: true },
    { name: 'Sita Prasad', age: 37, locality: 'Amberpet', street: '2-2-18, Amberpet Main Road', lang: 'te', vehicle: true, kids: 1 },
  ] },
  { owner: { name: 'Zaheer Ahmed', phone: '9100000029', lang: 'hi' }, people: [
    { name: 'Zaheer Ahmed', age: 77, locality: 'Chaderghat', street: '3-4-560, Chaderghat', lang: 'hi', livesAlone: true, visual: true, mobility: 'NEEDS_ASSISTANCE' },
  ] },
  { owner: { name: 'Mahesh Babu Gaddam', phone: '9100000031', lang: 'te' }, people: [
    { name: 'Mahesh Babu Gaddam', age: 44, locality: 'Moosarambagh', street: '16-8-23, Shalivahana Nagar', lang: 'te' },
    { name: 'Anasuya Gaddam', age: 2, locality: 'Moosarambagh', street: '16-8-23, Shalivahana Nagar', lang: 'te', notes: 'Toddler with fever since yesterday.' },
  ] },
  { owner: { name: 'Anjali Deshpande', phone: '9100000030', lang: 'en' }, people: [
    { name: 'Anjali Deshpande', age: 27, locality: 'Golnaka', street: 'Flat 5, Lakshmi Towers, Golnaka', lang: 'en', vehicle: true },
  ] },
];

interface VolunteerSeed {
  name: string;
  phone: string;
  at: [number, number];
  vehicle: VehicleType;
  skills: Skill[];
  capacity?: number;
  available?: boolean;
  completed?: number;
}

const VOLUNTEERS: VolunteerSeed[] = [
  { name: 'Arjun Reddy', phone: '9200000001', at: [17.3855, 78.4815], vehicle: 'CAR', skills: ['FIRST_AID', 'TELUGU', 'HEAVY_LIFTING'], completed: 3 },
  { name: 'Sravani Kondapalli', phone: '9200000002', at: [17.4065, 78.4775], vehicle: 'CAR', skills: ['MEDICAL', 'TELUGU', 'HINDI'], completed: 5 },
  { name: 'Mohammed Zaid', phone: '9200000003', at: [17.3615, 78.4735], vehicle: 'BOAT', skills: ['BOAT_OPERATION', 'SWIMMING', 'HINDI', 'FIRST_AID'], completed: 4 },
  { name: 'Kiran Kumar Naik', phone: '9200000004', at: [17.3925, 78.5245], vehicle: 'BOAT', skills: ['BOAT_OPERATION', 'SWIMMING', 'TELUGU', 'HEAVY_LIFTING'], completed: 2 },
  { name: 'Dr. Neha Agarwal', phone: '9200000005', at: [17.4145, 78.4485], vehicle: 'CAR', skills: ['MEDICAL', 'HINDI'], completed: 6 },
  { name: 'Vamshi Krishna', phone: '9200000006', at: [17.3705, 78.5285], vehicle: 'BIKE', skills: ['FIRST_AID', 'TELUGU', 'SWIMMING'], completed: 2 },
  { name: 'Rahul Verma', phone: '9200000007', at: [17.4005, 78.4905], vehicle: 'VAN', skills: ['HEAVY_LIFTING', 'HINDI'], capacity: 3, completed: 4 },
  { name: 'Swathi Bandaru', phone: '9200000008', at: [17.3485, 78.5005], vehicle: 'NONE', skills: ['FIRST_AID', 'SIGN_LANGUAGE', 'TELUGU'], completed: 1 },
  { name: 'Imtiaz Ali', phone: '9200000009', at: [17.3655, 78.4425], vehicle: 'BIKE', skills: ['SWIMMING', 'HINDI'], completed: 1 },
  { name: 'Lavanya Gudimetla', phone: '9200000010', at: [17.4265, 78.5105], vehicle: 'CAR', skills: ['FIRST_AID', 'TELUGU'], available: false, completed: 2 },
  { name: 'Suresh Pillai', phone: '9200000011', at: [17.3815, 78.4575], vehicle: 'VAN', skills: ['HEAVY_LIFTING', 'FIRST_AID', 'TELUGU'], capacity: 3, completed: 3 },
  { name: 'Ayesha Noor', phone: '9200000012', at: [17.3545, 78.4855], vehicle: 'NONE', skills: ['MEDICAL', 'HINDI'], completed: 2 },
  { name: 'Praveen Chandra', phone: '9200000013', at: [17.3955, 78.4605], vehicle: 'BIKE', skills: ['FIRST_AID', 'TELUGU'], completed: 0 },
  { name: 'Nikhil Joshi', phone: '9200000014', at: [17.4325, 78.4685], vehicle: 'CAR', skills: ['HINDI', 'HEAVY_LIFTING'], available: false, completed: 1 },
  { name: 'Revathi Muppala', phone: '9200000015', at: [17.3745, 78.5395], vehicle: 'CAR', skills: ['MEDICAL', 'TELUGU', 'SIGN_LANGUAGE'], completed: 3 },
];

const SHELTERS = [
  { name: 'Nizam College Community Hall', address: 'Basheerbagh, Hyderabad 500001', lat: 17.399, lng: 78.474, capacity: 300, occupancy: 41, accessible: true, hasMedicalSupport: true, hasPowerBackup: true },
  { name: 'Govt. Boys High School, Amberpet', address: 'Amberpet Main Road, Hyderabad 500013', lat: 17.3925, lng: 78.5195, capacity: 180, occupancy: 63, accessible: true, hasMedicalSupport: false, hasPowerBackup: true },
  { name: 'GHMC Community Hall, Saidabad', address: 'Saidabad Colony, Hyderabad 500059', lat: 17.357, lng: 78.517, capacity: 120, occupancy: 97, accessible: false, hasMedicalSupport: false, hasPowerBackup: false },
  { name: 'ZPHS Yakutpura', address: 'Yakutpura, Hyderabad 500023', lat: 17.3555, lng: 78.497, capacity: 150, occupancy: 22, accessible: false, hasMedicalSupport: true, hasPowerBackup: true },
  { name: 'Osmania University Arts College Hall', address: 'OU Campus, Tarnaka, Hyderabad 500007', lat: 17.413, lng: 78.528, capacity: 400, occupancy: 58, accessible: true, hasMedicalSupport: true, hasPowerBackup: true },
];

function toInput(p: PersonSeed): VulnerabilityInput {
  return {
    age: p.age,
    livesAlone: !!p.livesAlone,
    mobility: p.mobility ?? 'INDEPENDENT',
    medicalDependencies: p.med ?? [],
    pregnant: !!p.pregnant,
    pregnancyTrimester: p.pregnant ?? null,
    childrenUnder5Count: p.kids ?? 0,
    visualImpairment: !!p.visual,
    hearingImpairment: !!p.hearing,
    cognitiveImpairment: !!p.cognitive,
    hasVehicle: !!p.vehicle,
  };
}

async function wipe() {
  await prisma.$transaction([
    prisma.activityLog.deleteMany(),
    prisma.requestEvent.deleteMany(),
    prisma.alertReceipt.deleteMany(),
    prisma.helpRequest.deleteMany(),
    prisma.alert.deleteMany(),
    prisma.hazardZone.deleteMany(),
    prisma.shelter.deleteMany(),
    prisma.citizenProfile.deleteMany(),
    prisma.volunteerProfile.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

async function main() {
  console.log('Seeding ClimateSOS — Musi River flood scenario…');
  await wipe();

  const [adminHash, citizenHash, volunteerHash] = await Promise.all([
    bcrypt.hash('admin123', 10),
    bcrypt.hash('citizen123', 10),
    bcrypt.hash('volunteer123', 10),
  ]);

  const admin = await prisma.user.create({
    data: { id: 'demo-9000000000', name: 'GHMC Control Room', phone: '9000000000', passwordHash: adminHash, role: 'ADMIN', preferredLanguage: 'en' },
  });

  /* ---------- hazard zone ---------- */
  const zone = await prisma.hazardZone.create({
    data: { name: 'Musi River Flood Zone', type: 'FLOOD', severity: 4, polygon: JSON.stringify(MUSI_POLYGON), active: true, createdAt: minutesAgo(300) },
  });
  const zoneHit = [{ name: zone.name, severity: zone.severity }];

  /* ---------- shelters ---------- */
  const shelters = [];
  for (const s of SHELTERS) shelters.push(await prisma.shelter.create({ data: s }));

  /* ---------- citizens ---------- */
  type SeededProfile = { id: string; seed: PersonSeed; lat: number; lng: number; inZone: boolean; ownerId: string };
  const profiles: SeededProfile[] = [];
  for (const fam of FAMILIES) {
    const owner = await prisma.user.create({
      data: { id: `demo-${fam.owner.phone}`, name: fam.owner.name, phone: fam.owner.phone, passwordHash: citizenHash, role: 'CITIZEN', preferredLanguage: fam.owner.lang },
    });
    // Family members share a house: one jitter per family.
    const [baseLat, baseLng] = LOCALITIES[fam.people[0].locality];
    const lat = +(baseLat + jitter()).toFixed(6);
    const lng = +(baseLng + jitter()).toFixed(6);
    for (const p of fam.people) {
      const inZone = pointInPolygon(lat, lng, MUSI_POLYGON);
      const score = computeVulnerability(toInput(p), inZone ? zoneHit : []).score;
      const contactIsOwner = p.name !== fam.owner.name;
      const row = await prisma.citizenProfile.create({
        data: {
          registeredById: owner.id,
          fullName: p.name,
          age: p.age,
          phone: p.name === fam.owner.name ? fam.owner.phone : null,
          address: `${p.street}, ${p.locality}, Hyderabad`,
          locality: p.locality,
          lat,
          lng,
          livesAlone: !!p.livesAlone,
          mobility: p.mobility ?? 'INDEPENDENT',
          visualImpairment: !!p.visual,
          hearingImpairment: !!p.hearing,
          cognitiveImpairment: !!p.cognitive,
          medicalDependencies: JSON.stringify(p.med ?? []),
          pregnant: !!p.pregnant,
          pregnancyTrimester: p.pregnant ?? null,
          childrenUnder5Count: p.kids ?? 0,
          hasVehicle: !!p.vehicle,
          primaryLanguage: p.lang ?? fam.owner.lang,
          emergencyContactName: contactIsOwner ? fam.owner.name : 'Ward Office, GHMC Circle 6',
          emergencyContactPhone: contactIsOwner ? fam.owner.phone : '9440000100',
          notes: p.notes ?? null,
          vulnerabilityScore: score,
          createdAt: minutesAgo(60 * 24 * (3 + Math.floor(rand() * 20))),
        },
      });
      profiles.push({ id: row.id, seed: p, lat, lng, inZone, ownerId: owner.id });
    }
  }

  /* ---------- volunteers ---------- */
  const volunteers: { id: string; userId: string; name: string; lat: number; lng: number }[] = [];
  for (const v of VOLUNTEERS) {
    const user = await prisma.user.create({
      data: { id: `demo-${v.phone}`, name: v.name, phone: v.phone, passwordHash: volunteerHash, role: 'VOLUNTEER', preferredLanguage: v.skills.includes('TELUGU') ? 'te' : 'en' },
    });
    const row = await prisma.volunteerProfile.create({
      data: {
        userId: user.id,
        lat: v.at[0],
        lng: v.at[1],
        available: v.available ?? true,
        hasVehicle: v.vehicle !== 'NONE',
        vehicleType: v.vehicle,
        skills: JSON.stringify(v.skills),
        maxCapacity: v.capacity ?? 2,
        completedCount: 0,
        locationUpdatedAt: minutesAgo(2 + Math.floor(rand() * 10)),
      },
    });
    volunteers.push({ id: row.id, userId: user.id, name: v.name, lat: v.at[0], lng: v.at[1] });
  }
  const vol = (name: string) => {
    const v = volunteers.find((x) => x.name === name);
    if (!v) throw new Error(`Unknown volunteer ${name}`);
    return v;
  };
  const person = (name: string) => {
    const p = profiles.find((x) => x.seed.name === name);
    if (!p) throw new Error(`Unknown person ${name}`);
    return p;
  };

  /* ---------- an earlier alert (already escalated) ---------- */
  const alertSentMin = 190;
  const pastAlert = await prisma.alert.create({
    data: {
      hazardZoneId: zone.id,
      title: 'Musi water level rising — Osman Sagar gates opened',
      messageEn: 'Water is being released from Osman Sagar. Low-lying areas along the Musi may flood within 3 hours. Please tell us if you are safe or need help.',
      messageTe: 'ఉస్మాన్ సాగర్ నుండి నీటిని విడుదల చేస్తున్నారు. మూసీ వెంట లోతట్టు ప్రాంతాలు 3 గంటల్లో మునిగిపోవచ్చు. మీరు సురక్షితంగా ఉన్నారా లేదా సహాయం కావాలా తెలియజేయండి.',
      messageHi: 'उस्मान सागर से पानी छोड़ा जा रहा है। मूसी के किनारे निचले इलाकों में 3 घंटे में बाढ़ आ सकती है। कृपया बताएं कि आप सुरक्षित हैं या आपको मदद चाहिए।',
      severity: 4,
      sentAt: minutesAgo(alertSentMin),
      checkInDeadlineMinutes: 30,
      escalatedAt: minutesAgo(alertSentMin - 30),
      sentById: admin.id,
    },
  });

  // Who answered the earlier alert, and how.
  const silentEarlier = new Set(['Narasimha Rao', 'Gopal Chary', 'Raghavendra Swamy', 'Pochamma Kurma']);
  const helpEarlier = new Set(['Syeda Zubeda Begum', 'Venkatesh Goud', 'Meena Kumari', 'Abdul Kareem', 'Priya Sharma', 'Bhavani Shankar', 'Zaheer Ahmed', 'Krishna Murthy']);
  for (const p of profiles.filter((x) => x.inZone)) {
    const response = silentEarlier.has(p.seed.name) ? 'NONE' : helpEarlier.has(p.seed.name) ? 'NEED_HELP' : 'SAFE';
    const respondedAt = response === 'NONE' ? null : minutesAgo(alertSentMin - 2 - Math.floor(rand() * 20));
    await prisma.alertReceipt.create({
      data: { alertId: pastAlert.id, citizenProfileId: p.id, deliveredAt: minutesAgo(alertSentMin), response, respondedAt },
    });
    await prisma.citizenProfile.update({
      where: { id: p.id },
      data: {
        checkInStatus: response === 'SAFE' ? 'SAFE' : response === 'NEED_HELP' ? 'NEEDS_HELP' : 'UNRESPONSIVE',
        lastCheckIn: respondedAt,
      },
    });
  }

  /* ---------- help requests with timelines ---------- */
  interface RequestSeed {
    who: string;
    source: RequestSource;
    status: RequestStatus;
    createdMin: number;
    volunteer?: string;
    shelter?: number;
    steps?: { assigned?: number; enRoute?: number; reached?: number; resolved?: number };
    notes?: string[];
  }
  const REQUESTS: RequestSeed[] = [
    // Open — waiting for a volunteer
    { who: 'Raghavendra Swamy', source: 'AUTO_FLAGGED', status: 'PENDING', createdMin: 160 },
    { who: 'Narasimha Rao', source: 'AUTO_FLAGGED', status: 'PENDING', createdMin: 160 },
    { who: 'Meena Kumari', source: 'SELF', status: 'PENDING', createdMin: 22 },
    { who: 'Pochamma Kurma', source: 'AUTO_FLAGGED', status: 'PENDING', createdMin: 160, notes: ['Neighbour reports water entering ground floor.'] },
    { who: 'Pooja Verma', source: 'SELF', status: 'PENDING', createdMin: 22, notes: ['Two toddlers; ground-floor house, water at the doorstep.'] },
    { who: 'Anasuya Gaddam', source: 'SELF', status: 'PENDING', createdMin: 6 },
    { who: 'Ayesha Siddiqui', source: 'SELF', status: 'PENDING', createdMin: 9 },
    { who: 'Ramesh Babu', source: 'SELF', status: 'PENDING', createdMin: 4, notes: ['Fallen tree blocking the lane; asking for help clearing it for neighbours.'] },
    // Open — in progress
    { who: 'Syeda Zubeda Begum', source: 'SOS', status: 'EN_ROUTE', createdMin: 38, volunteer: 'Mohammed Zaid', steps: { assigned: 34, enRoute: 30 } },
    { who: 'Gopal Chary', source: 'AUTO_FLAGGED', status: 'ASSIGNED', createdMin: 160, volunteer: 'Arjun Reddy', steps: { assigned: 6 } },
    { who: 'Venkatesh Goud', source: 'SELF', status: 'REACHED', createdMin: 70, volunteer: 'Revathi Muppala', steps: { assigned: 64, enRoute: 60, reached: 41 } },
    { who: 'Abdul Kareem', source: 'SELF', status: 'ASSIGNED', createdMin: 25, volunteer: 'Suresh Pillai', steps: { assigned: 12 } },
    // Resolved
    { who: 'Priya Sharma', source: 'SELF', status: 'EVACUATED', createdMin: 175, volunteer: 'Sravani Kondapalli', shelter: 0, steps: { assigned: 170, enRoute: 166, reached: 151, resolved: 128 } },
    { who: 'Bhavani Shankar', source: 'SELF', status: 'EVACUATED', createdMin: 168, volunteer: 'Kiran Kumar Naik', shelter: 1, steps: { assigned: 160, enRoute: 157, reached: 140, resolved: 117 } },
    { who: 'Krishna Murthy', source: 'SELF', status: 'SAFE', createdMin: 150, volunteer: 'Dr. Neha Agarwal', steps: { assigned: 146, enRoute: 143, reached: 118, resolved: 100 }, notes: ['Insulin supply checked; staying with neighbour on first floor.'] },
    { who: 'Mary Prasad', source: 'ADMIN_ENTERED', status: 'EVACUATED', createdMin: 132, volunteer: 'Rahul Verma', shelter: 3, steps: { assigned: 128, enRoute: 124, reached: 109, resolved: 92 } },
    { who: 'Fatima Khan', source: 'SOS', status: 'EVACUATED', createdMin: 96, volunteer: 'Imtiaz Ali', shelter: 0, steps: { assigned: 93, enRoute: 91, reached: 80, resolved: 61 } },
    { who: 'Saraswathi Yadav', source: 'SELF', status: 'CANCELLED', createdMin: 110, steps: { resolved: 101 }, notes: ['Son arrived with car; family evacuated themselves.'] },
  ];

  const completedBy = new Map<string, number>();
  for (const r of REQUESTS) {
    const p = person(r.who);
    const v = r.volunteer ? vol(r.volunteer) : null;
    const waiting = r.status === 'PENDING' ? r.createdMin : r.steps?.assigned ? r.createdMin - r.steps.assigned : 0;
    const prio = computePriority(toInput(p.seed), {
      zones: p.inZone ? zoneHit : [],
      source: r.source,
      unresponsive: r.source === 'AUTO_FLAGGED',
      minutesWaiting: waiting,
    });
    const resolved = ['EVACUATED', 'SAFE', 'CANCELLED'].includes(r.status);
    const shelter = r.shelter !== undefined ? shelters[r.shelter] : null;
    const created = minutesAgo(r.createdMin);
    const req = await prisma.helpRequest.create({
      data: {
        citizenProfileId: p.id,
        source: r.source,
        status: r.status,
        priorityScore: prio.score,
        priorityLevel: prio.level,
        scoreBreakdown: JSON.stringify(prio.breakdown),
        assignedVolunteerId: v?.id ?? null,
        shelterId: shelter?.id ?? null,
        hazardZoneId: p.inZone ? zone.id : null,
        alertId: r.source === 'AUTO_FLAGGED' ? pastAlert.id : null,
        etaMinutes: v ? etaMinutes(haversineKm(v.lat, v.lng, p.lat, p.lng)) : null,
        assignedAt: r.steps?.assigned ? minutesAgo(r.steps.assigned) : null,
        acceptedAt: r.steps?.enRoute ? minutesAgo(r.steps.enRoute) : r.steps?.assigned ? minutesAgo(r.steps.assigned - 1) : null,
        reachedAt: r.steps?.reached ? minutesAgo(r.steps.reached) : null,
        resolvedAt: resolved && r.steps?.resolved ? minutesAgo(r.steps.resolved) : null,
        createdAt: created,
        updatedAt: minutesAgo(Math.min(r.createdMin, r.steps?.resolved ?? r.steps?.reached ?? r.steps?.enRoute ?? r.steps?.assigned ?? r.createdMin)),
      },
    });

    const events: { type: string; message: string; at: number; actorId: string | null }[] = [];
    const createdMsg: Record<RequestSource, string> = {
      SELF: 'Replied "I need help" to the alert',
      SOS: 'SOS button pressed',
      AUTO_FLAGGED: 'No response to alert before the deadline — automatically flagged',
      ADMIN_ENTERED: 'Logged by the control room after a phone call',
    };
    events.push({ type: 'CREATED', message: createdMsg[r.source], at: r.createdMin, actorId: r.source === 'ADMIN_ENTERED' ? admin.id : p.ownerId });
    for (const n of r.notes ?? []) events.push({ type: 'NOTE', message: n, at: r.createdMin - 1, actorId: admin.id });
    if (v && r.steps?.assigned) {
      events.push({ type: 'ASSIGNED', message: `${v.name} assigned · ETA ${etaMinutes(haversineKm(v.lat, v.lng, p.lat, p.lng))} min`, at: r.steps.assigned, actorId: admin.id });
    }
    if (v && r.steps?.enRoute) events.push({ type: 'EN_ROUTE', message: `${v.name} is on the way`, at: r.steps.enRoute, actorId: v.userId });
    if (v && r.steps?.reached) events.push({ type: 'REACHED', message: `${v.name} reached ${p.seed.name}`, at: r.steps.reached, actorId: v.userId });
    if (r.steps?.resolved) {
      const msg = r.status === 'EVACUATED' ? `Evacuated to ${shelter?.name}` : r.status === 'SAFE' ? 'Helped in place — marked safe' : 'Cancelled by the family — person is safe';
      events.push({ type: r.status, message: msg, at: r.steps.resolved, actorId: v?.userId ?? p.ownerId });
    }
    for (const e of events) {
      await prisma.requestEvent.create({ data: { requestId: req.id, actorId: e.actorId, type: e.type, message: e.message, createdAt: minutesAgo(e.at) } });
      await prisma.activityLog.create({
        data: {
          actorId: e.actorId,
          action: `request.${e.type.toLowerCase()}`,
          entityType: 'HelpRequest',
          entityId: req.id,
          details: JSON.stringify({ person: p.seed.name, locality: p.seed.locality, message: e.message }),
          createdAt: minutesAgo(e.at),
        },
      });
    }

    if (v && !resolved) {
      await prisma.volunteerProfile.update({ where: { id: v.id }, data: { activeAssignmentCount: { increment: 1 } } });
    }
    if (v && (r.status === 'EVACUATED' || r.status === 'SAFE')) completedBy.set(v.id, (completedBy.get(v.id) ?? 0) + 1);
    await prisma.citizenProfile.update({
      where: { id: p.id },
      data: { checkInStatus: resolved ? 'SAFE' : r.source === 'AUTO_FLAGGED' ? 'UNRESPONSIVE' : 'NEEDS_HELP' },
    });
  }

  // Completed counts = earlier deployments (from VOLUNTEERS) + today's seeded rescues.
  for (const v of VOLUNTEERS) {
    const row = vol(v.name);
    await prisma.volunteerProfile.update({
      where: { id: row.id },
      data: { completedCount: (v.completed ?? 0) + (completedBy.get(row.id) ?? 0) },
    });
  }

  await prisma.activityLog.createMany({
    data: [
      { actorId: admin.id, action: 'zone.created', entityType: 'HazardZone', entityId: zone.id, details: JSON.stringify({ name: zone.name, severity: 4 }), createdAt: minutesAgo(300) },
      { actorId: admin.id, action: 'alert.broadcast', entityType: 'Alert', entityId: pastAlert.id, details: JSON.stringify({ zone: zone.name, people: profiles.filter((p) => p.inZone).length, deadlineMinutes: 30 }), createdAt: minutesAgo(alertSentMin) },
      { actorId: null, action: 'alert.escalated', entityType: 'Alert', entityId: pastAlert.id, details: JSON.stringify({ unresponsive: silentEarlier.size, trigger: 'deadline' }), createdAt: minutesAgo(alertSentMin - 30) },
    ],
  });

  const inZone = profiles.filter((p) => p.inZone).length;
  await prisma.user.updateMany({ data: { isDemo: true } });
  console.log(`\n✔ ${profiles.length} people (${inZone} inside the Musi River Flood Zone), ${volunteers.length} volunteers, ${shelters.length} shelters, ${REQUESTS.length} help requests.\n`);
  console.log('Demo logins');
  console.log('  Control room   9000000000 / admin123');
  console.log('  Citizen        9100000001 / citizen123   (Ravi Kumar — manages himself and his mother, Chaderghat)');
  console.log('  Volunteer      9200000001 / volunteer123 (Arjun Reddy — car, first aid, Telugu)');
  console.log('  Every seeded citizen uses citizen123 (9100000001–9100000030); every volunteer uses volunteer123 (9200000001–9200000015).\n');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
