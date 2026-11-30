require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const connectDB = require("./config/database");
const WorkoutPlan = require("./models/WorkoutPlan");
const WorkoutSession = require("./models/WorkoutSession");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8000;

app.get("/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  if (!dbConnected) {
    return res.status(503).json({ status: "unhealthy", db: "disconnected" });
  }
  res.json({ status: "ok", service: "fitness-coaching-api", db: "connected" });
});

const createPlanSchema = z.object({
  name: z.string().min(3),
  coachId: z.string().min(1),
  clientId: z.string().min(1),
  goal: z.enum(["strength", "fat_loss", "endurance"]),
  exercises: z.array(z.string().min(1)).min(1),
  status: z.enum(["active", "completed"]).optional()
});

app.post("/api/v1/plans", async (req, res) => {
  const parsed = createPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({ error: "Invalid workout plan", details: parsed.error.flatten() });
  }
  try {
    const plan = await WorkoutPlan.create(parsed.data);
    res.status(201).json(plan);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/v1/plans", async (req, res) => {
  const filter = {};
  if (req.query.coachId) filter.coachId = req.query.coachId;
  if (req.query.clientId) filter.clientId = req.query.clientId;
  if (req.query.status) filter.status = req.query.status;

  try {
    const plans = await WorkoutPlan.find(filter).sort({ createdAt: -1 });
    res.json({ count: plans.length, plans });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const createSessionSchema = z.object({
  planId: z.string().min(1),
  clientId: z.string().min(1),
  durationMinutes: z.number().int().min(1),
  caloriesBurned: z.number().min(0).optional(),
  notes: z.string().optional()
});

app.post("/api/v1/sessions", async (req, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({ error: "Invalid workout session", details: parsed.error.flatten() });
  }
  try {
    const plan = await WorkoutPlan.findById(parsed.data.planId);
    if (!plan) {
      return res.status(404).json({ error: "WorkoutPlan not found" });
    }
    const session = await WorkoutSession.create(parsed.data);
    res.status(201).json(session);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/v1/analytics/progress/:clientId", async (req, res) => {
  const { clientId } = req.params;
  try {
    const [plans, sessions] = await Promise.all([
      WorkoutPlan.find({ clientId }),
      WorkoutSession.find({ clientId }).sort({ completedAt: -1 })
    ]);

    const totalDurationMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
    const totalCaloriesBurned = sessions.reduce((sum, s) => sum + (s.caloriesBurned || 0), 0);

    res.json({
      clientId,
      plans: {
        total: plans.length,
        active: plans.filter((p) => p.status === "active").length,
        completed: plans.filter((p) => p.status === "completed").length
      },
      sessions: {
        totalCompleted: sessions.length,
        totalDurationMinutes,
        totalCaloriesBurned,
        averageDurationMinutes: sessions.length
          ? Math.round(totalDurationMinutes / sessions.length)
          : 0
      },
      recentSessions: sessions.slice(0, 5)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Fitness Coaching API listening on port ${PORT}`));
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err);
    process.exit(1);
  });
