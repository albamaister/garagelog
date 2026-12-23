import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import {
  computeServiceAlerts,
  convertDistance,
  convertIntervalDistance,
  ensureDefaultIntervals,
  normalizePart,
  normalizeUnit,
} from './services/intervalEngine';
import {
  parseMaintenanceFromAudio,
  parseMaintenanceFromText,
} from './services/maintenanceParser';
import {
  createRequireAuth,
  normalizeSubscriptionTier,
  type AuthenticatedUser,
} from './middleware/requireAuth';

const app = express();
const prisma = new PrismaClient();
const requireAuth = createRequireAuth(prisma);
const PORT = Number(process.env.PORT) || 3000;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MIN_VEHICLE_YEAR = 1900;
const MAX_FREE_VEHICLES = 1;

app.use(cors());
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
});

const SUPPORTED_AUDIO_TYPES = new Set([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/wav',
  'audio/webm',
  'audio/ogg',
  'audio/3gpp',
]);

class VehicleLimitReachedError extends Error {}

// Returns the vehicle only if it belongs to the user; callers must answer 404 otherwise
async function getOwnedVehicle(vehicleId: string, userId: string) {
  return prisma.vehicle.findFirst({ where: { id: vehicleId, userId } });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidYear(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_VEHICLE_YEAR &&
    value <= new Date().getFullYear() + 2
  );
}

function isValidMileage(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

const YEAR_ERROR = `year must be an integer between ${MIN_VEHICLE_YEAR} and ${
  new Date().getFullYear() + 2
}.`;

// 1. Check API status and Supabase database connection (public)
app.get('/api/status', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, message: 'API and Database connected successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Database connection error.' });
  }
});

function toProfile(user: AuthenticatedUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    subscriptionTier: user.subscriptionTier,
    limits: { maxFreeVehicles: MAX_FREE_VEHICLES },
  };
}

// 1b. Authenticated profile with plan and plan limits
app.get('/api/me', requireAuth, (req, res) => {
  res.json({ success: true, data: toProfile(req.user!) });
});

// 1c. Switch the plan manually (development/sandbox testing only)
app.patch('/api/me/tier', requireAuth, async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res
        .status(403)
        .json({ error: 'Manual tier switching is disabled in production.' });
    }

    const subscriptionTier = req.body?.subscriptionTier;
    if (subscriptionTier !== 'free' && subscriptionTier !== 'premium') {
      return res.status(400).json({
        error: 'subscriptionTier must be either "free" or "premium".',
      });
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: { subscriptionTier },
    });

    res.json({
      success: true,
      data: toProfile({
        ...req.user!,
        name: updated.name,
        subscriptionTier: normalizeSubscriptionTier(updated.subscriptionTier),
      }),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update the subscription tier.' });
  }
});

// 2. Parse maintenance action, standardized part, and mileage with Gemini
app.post('/api/parse-maintenance', requireAuth, async (req, res) => {
  try {
    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ error: 'Please provide text to parse.' });
    }

    const data = await parseMaintenanceFromText(String(text));

    res.json({ success: true, data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to process the maintenance text.' });
  }
});

// 2b. Parse a spoken maintenance entry from an uploaded audio recording
app.post(
  '/api/parse-maintenance/audio',
  // Auth runs before Multer so unauthenticated requests cannot upload files into memory
  requireAuth,
  (req, res, next) => {
    // Wrapped so Multer errors become JSON responses instead of Express HTML pages
    upload.single('audio')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: 'Audio file is too large. The maximum size is 5 MB.',
          });
        }
        return res.status(400).json({ error: `Upload error: ${err.message}` });
      }
      if (err) {
        console.error(err);
        return res.status(400).json({ error: 'Invalid audio upload.' });
      }
      next();
    });
  },
  async (req, res) => {
    try {
      const file = req.file;

      if (!file || file.size === 0) {
        return res.status(400).json({
          error: 'Please provide a non-empty audio file in the "audio" field.',
        });
      }

      const rawMimeType = file.mimetype.split(';')[0].trim().toLowerCase();

      if (!SUPPORTED_AUDIO_TYPES.has(rawMimeType)) {
        return res.status(400).json({
          error: `Unsupported audio type: ${rawMimeType || 'unknown'}.`,
        });
      }

      const mimeType =
        rawMimeType === 'audio/m4a' || rawMimeType === 'audio/x-m4a'
          ? 'audio/mp4'
          : rawMimeType;

      const { action, part, mileage, transcript } =
        await parseMaintenanceFromAudio(file.buffer, mimeType);

      if (!action || !part) {
        return res.status(422).json({
          error: 'Could not detect a vehicle maintenance entry in the audio.',
          transcript,
        });
      }

      res.json({
        success: true,
        data: { action, part, mileage, transcript },
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to process the maintenance audio.' });
    }
  }
);

// 3. List the authenticated user's vehicles
app.get('/api/vehicles', requireAuth, async (req, res) => {
  try {
    const vehicles = await prisma.vehicle.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ success: true, data: vehicles });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve vehicles.' });
  }
});

// 4. Create a vehicle and seed its default service intervals
app.post('/api/vehicles', requireAuth, async (req, res) => {
  try {
    const { make, model, year, currentMileage, distanceUnit } = req.body ?? {};

    if (!isNonEmptyString(make)) {
      return res.status(400).json({ error: 'make must be a non-empty string.' });
    }
    if (!isNonEmptyString(model)) {
      return res.status(400).json({ error: 'model must be a non-empty string.' });
    }
    if (!isValidYear(year)) {
      return res.status(400).json({ error: YEAR_ERROR });
    }
    if (!isValidMileage(currentMileage)) {
      return res
        .status(400)
        .json({ error: 'currentMileage must be an integer >= 0.' });
    }
    if (distanceUnit !== 'mi' && distanceUnit !== 'km') {
      return res
        .status(400)
        .json({ error: 'distanceUnit must be either "mi" or "km".' });
    }

    const userId = req.user!.id;
    const unit = normalizeUnit(distanceUnit);

    const vehicle = await prisma.$transaction(async tx => {
      // The row lock serializes concurrent creations by the same user
      await tx.$executeRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

      // Only creation is gated: owners above the limit keep full access to what they have
      if (req.user!.subscriptionTier !== 'premium') {
        const vehicleCount = await tx.vehicle.count({ where: { userId } });
        if (vehicleCount >= MAX_FREE_VEHICLES) {
          throw new VehicleLimitReachedError();
        }
      }

      const created = await tx.vehicle.create({
        data: {
          userId,
          make: make.trim(),
          model: model.trim(),
          year,
          currentMileage,
          distanceUnit: unit,
        },
      });

      await ensureDefaultIntervals(tx, created.id, unit);

      return created;
    });

    res.status(201).json({ success: true, data: vehicle });
  } catch (error) {
    if (error instanceof VehicleLimitReachedError) {
      return res.status(403).json({
        error:
          'Free plan is limited to 1 vehicle. Upgrade to Premium to add more vehicles.',
        code: 'VEHICLE_LIMIT_REACHED',
      });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to create the vehicle.' });
  }
});

// 5. Update a vehicle's make, model, and/or year
app.patch('/api/vehicles/:vehicleId', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const body = req.body ?? {};
    const { make, model, year } = body;

    if ('distanceUnit' in body || 'currentMileage' in body) {
      return res.status(400).json({
        error:
          'distanceUnit and currentMileage cannot be changed here. Use the /unit and /mileage endpoints.',
      });
    }
    if (make === undefined && model === undefined && year === undefined) {
      return res
        .status(400)
        .json({ error: 'Provide at least one of make, model, or year.' });
    }
    if (make !== undefined && !isNonEmptyString(make)) {
      return res.status(400).json({ error: 'make must be a non-empty string.' });
    }
    if (model !== undefined && !isNonEmptyString(model)) {
      return res.status(400).json({ error: 'model must be a non-empty string.' });
    }
    if (year !== undefined && !isValidYear(year)) {
      return res.status(400).json({ error: YEAR_ERROR });
    }

    const updatedVehicle = await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: {
        ...(make !== undefined ? { make: make.trim() } : {}),
        ...(model !== undefined ? { model: model.trim() } : {}),
        ...(year !== undefined ? { year } : {}),
      },
    });

    res.json({ success: true, data: updatedVehicle });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update the vehicle.' });
  }
});

// 6. Delete a vehicle (records and intervals are removed by cascade)
app.delete('/api/vehicles/:vehicleId', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    await prisma.vehicle.delete({ where: { id: vehicle.id } });

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete the vehicle.' });
  }
});

// 7. Fetch a vehicle's maintenance history, intervals, and computed alerts
app.get('/api/vehicles/:vehicleId/maintenance', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const unit = normalizeUnit(vehicle.distanceUnit);

    const [records, intervals] = await Promise.all([
      prisma.maintenanceRecord.findMany({
        where: { vehicleId: vehicle.id },
        orderBy: { date: 'desc' },
      }),
      ensureDefaultIntervals(prisma, vehicle.id, unit),
    ]);

    const alerts = computeServiceAlerts(vehicle, records, intervals);
    const nextAlert = alerts[0] ?? null;

    res.json({
      success: true,
      vehicle,
      data: records,
      intervals,
      alerts,
      nextAlert,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve maintenance history.' });
  }
});

// 8. Save confirmed maintenance record and update vehicle odometer
app.post('/api/vehicles/:vehicleId/maintenance', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const { action, part, mileage } = req.body ?? {};

    if (!action || !part) {
      return res
        .status(400)
        .json({ error: 'The action and part fields are required.' });
    }

    const hasMileage =
      mileage !== null && mileage !== undefined && mileage !== '';
    const numericMileage = hasMileage ? Number(mileage) : vehicle.currentMileage;

    if (!Number.isFinite(numericMileage) || numericMileage < 0) {
      return res
        .status(400)
        .json({ error: 'mileage must be a valid non-negative number.' });
    }

    const parsedMileage = Math.round(numericMileage);

    const normalizedPart = normalizePart(String(part));

    const record = await prisma.maintenanceRecord.create({
      data: {
        vehicleId: vehicle.id,
        action: String(action).trim(),
        part: normalizedPart,
        mileage: parsedMileage,
        isAiGenerated: true,
      },
    });

    if (parsedMileage > vehicle.currentMileage) {
      await prisma.vehicle.update({
        where: { id: vehicle.id },
        data: { currentMileage: parsedMileage },
      });
    }

    res.status(201).json({ success: true, data: record });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save the maintenance record.' });
  }
});

// 9. Create or update a custom service interval for a part
app.put('/api/vehicles/:vehicleId/intervals', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const { part, mileageInterval, monthsInterval } = req.body ?? {};

    const parsedDistance = Number(mileageInterval);
    const parsedMonths = Number(monthsInterval);

    if (
      !part ||
      Number.isNaN(parsedDistance) ||
      parsedDistance <= 0 ||
      Number.isNaN(parsedMonths) ||
      parsedMonths <= 0
    ) {
      return res.status(400).json({
        error:
          'Valid part, mileageInterval (>0), and monthsInterval (>0) are required.',
      });
    }

    const normalizedPart = normalizePart(String(part));

    const interval = await prisma.serviceInterval.upsert({
      where: {
        vehicleId_part: {
          vehicleId: vehicle.id,
          part: normalizedPart,
        },
      },
      update: {
        mileageInterval: Math.round(parsedDistance),
        monthsInterval: Math.round(parsedMonths),
      },
      create: {
        vehicleId: vehicle.id,
        part: normalizedPart,
        mileageInterval: Math.round(parsedDistance),
        monthsInterval: Math.round(parsedMonths),
      },
    });

    res.json({ success: true, data: interval });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save service interval.' });
  }
});

// 10. Manually update a vehicle's odometer
app.patch('/api/vehicles/:vehicleId/mileage', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const { currentMileage } = req.body ?? {};
    const parsedMileage =
      currentMileage === null || currentMileage === undefined || currentMileage === ''
        ? NaN
        : Number(currentMileage);

    if (!Number.isFinite(parsedMileage) || !isValidMileage(parsedMileage)) {
      return res
        .status(400)
        .json({ error: 'A valid non-negative integer currentMileage is required.' });
    }

    const updatedVehicle = await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: { currentMileage: parsedMileage },
    });

    const unit = normalizeUnit(updatedVehicle.distanceUnit);
    const [records, intervals] = await Promise.all([
      prisma.maintenanceRecord.findMany({
        where: { vehicleId: updatedVehicle.id },
        orderBy: { date: 'desc' },
      }),
      ensureDefaultIntervals(prisma, updatedVehicle.id, unit),
    ]);

    const alerts = computeServiceAlerts(updatedVehicle, records, intervals);

    res.json({
      success: true,
      vehicle: updatedVehicle,
      alerts,
      nextAlert: alerts[0] ?? null,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update vehicle mileage.' });
  }
});

// 11. Switch a vehicle's distance unit (mi <-> km) and convert existing data
app.patch('/api/vehicles/:vehicleId/unit', requireAuth, async (req, res) => {
  try {
    const vehicle = await getOwnedVehicle(
      String(req.params.vehicleId),
      req.user!.id
    );

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const { distanceUnit, convertExisting = true } = req.body ?? {};

    if (distanceUnit !== 'mi' && distanceUnit !== 'km') {
      return res
        .status(400)
        .json({ error: 'distanceUnit must be either "mi" or "km".' });
    }

    const fromUnit = normalizeUnit(vehicle.distanceUnit);
    const toUnit = normalizeUnit(distanceUnit);

    const [existingRecords, existingIntervals] = await Promise.all([
      prisma.maintenanceRecord.findMany({
        where: { vehicleId: vehicle.id },
      }),
      ensureDefaultIntervals(prisma, vehicle.id, fromUnit),
    ]);

    if (fromUnit !== toUnit) {
      await prisma.$transaction([
        prisma.vehicle.update({
          where: { id: vehicle.id },
          data: {
            distanceUnit: toUnit,
            ...(convertExisting
              ? {
                  currentMileage: convertDistance(
                    vehicle.currentMileage,
                    fromUnit,
                    toUnit
                  ),
                }
              : {}),
          },
        }),
        ...(convertExisting
          ? existingRecords.map(r =>
              prisma.maintenanceRecord.update({
                where: { id: r.id },
                data: { mileage: convertDistance(r.mileage, fromUnit, toUnit) },
              })
            )
          : []),
        ...(convertExisting
          ? existingIntervals.map(i =>
              prisma.serviceInterval.update({
                where: { id: i.id },
                data: {
                  mileageInterval: convertIntervalDistance(
                    i.mileageInterval,
                    fromUnit,
                    toUnit
                  ),
                },
              })
            )
          : []),
      ]);
    }

    const updatedVehicle = await prisma.vehicle.findUniqueOrThrow({
      where: { id: vehicle.id },
    });
    const [records, intervals] = await Promise.all([
      prisma.maintenanceRecord.findMany({
        where: { vehicleId: updatedVehicle.id },
        orderBy: { date: 'desc' },
      }),
      prisma.serviceInterval.findMany({
        where: { vehicleId: updatedVehicle.id },
      }),
    ]);

    const alerts = computeServiceAlerts(updatedVehicle, records, intervals);

    res.json({
      success: true,
      vehicle: updatedVehicle,
      data: records,
      intervals,
      alerts,
      nextAlert: alerts[0] ?? null,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update distance unit.' });
  }
});

const server = app.listen(PORT, '0.0.0.0', error => {
  // Express 5 reports listen failures (e.g. EADDRINUSE) through this callback
  if (error) throw error;
  console.log(`🚀 Backend server running at http://0.0.0.0:${PORT}`);
});

function shutdown(signal: NodeJS.Signals) {
  console.log(`${signal} received, shutting down.`);

  // Do not let a hung request block the platform's redeploy
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();

  server.close(async closeError => {
    try {
      await prisma.$disconnect();
    } catch (error) {
      console.error(error);
      process.exit(1);
    }
    process.exit(closeError ? 1 : 0);
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
