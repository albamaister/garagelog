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

const app = express();
const prisma = new PrismaClient();
const PORT = 3000;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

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

// 1. Check API status and Supabase database connection
app.get('/api/status', async (req, res) => {
  try {
    const userCount = await prisma.user.count();
    res.json({
      message: 'API and Database connected successfully',
      registeredUsers: userCount,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Database connection error.' });
  }
});

// 2. Parse maintenance action, standardized part, and mileage with Gemini
app.post('/api/parse-maintenance', async (req, res) => {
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

// Temporary helper for the MVP until real authentication is connected
async function getOrCreateDefaultVehicle() {
  let user = await prisma.user.findUnique({
    where: { email: 'demo@garagelog.app' },
    include: { vehicles: true },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: 'demo@garagelog.app',
        name: 'Demo Driver',
        vehicles: {
          create: {
            make: 'Toyota',
            model: 'RAV4',
            year: 2021,
            currentMileage: 49500,
            distanceUnit: 'mi',
          },
        },
      },
      include: { vehicles: true },
    });
  }

  if (user.vehicles.length === 0) {
    return prisma.vehicle.create({
      data: {
        userId: user.id,
        make: 'Toyota',
        model: 'RAV4',
        year: 2021,
        currentMileage: 49500,
        distanceUnit: 'mi',
      },
    });
  }

  return user.vehicles[0];
}

// 3. Fetch active vehicle, maintenance history, intervals, and computed alerts
app.get('/api/maintenance', async (req, res) => {
  try {
    const vehicle = await getOrCreateDefaultVehicle();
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

// 4. Save confirmed maintenance record and update vehicle odometer
app.post('/api/maintenance', async (req, res) => {
  try {
    const { action, part, mileage } = req.body;

    if (!action || !part) {
      return res
        .status(400)
        .json({ error: 'The action and part fields are required.' });
    }

    const vehicle = await getOrCreateDefaultVehicle();
    const numericMileage =
      mileage !== null && mileage !== undefined && mileage !== ''
        ? Number(mileage)
        : NaN;
    const parsedMileage = !Number.isNaN(numericMileage)
      ? Math.round(numericMileage)
      : vehicle.currentMileage;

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

// 5. Create or update a custom service interval for a part
app.put('/api/intervals', async (req, res) => {
  try {
    const { part, mileageInterval, monthsInterval } = req.body;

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

    const vehicle = await getOrCreateDefaultVehicle();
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

// 6. Manually update the current vehicle odometer
app.patch('/api/vehicle/mileage', async (req, res) => {
  try {
    const { currentMileage } = req.body;
    const parsedMileage = Number(currentMileage);

    if (Number.isNaN(parsedMileage) || parsedMileage < 0) {
      return res
        .status(400)
        .json({ error: 'A valid non-negative currentMileage is required.' });
    }

    const vehicle = await getOrCreateDefaultVehicle();
    const updatedVehicle = await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: { currentMileage: Math.round(parsedMileage) },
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

// 7. Switch vehicle distance unit (mi <-> km) and convert existing data
app.patch('/api/vehicle/unit', async (req, res) => {
  try {
    const { distanceUnit, convertExisting = true } = req.body;

    if (distanceUnit !== 'mi' && distanceUnit !== 'km') {
      return res
        .status(400)
        .json({ error: 'distanceUnit must be either "mi" or "km".' });
    }

    const vehicle = await getOrCreateDefaultVehicle();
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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Backend server running at http://0.0.0.0:${PORT}`);
});