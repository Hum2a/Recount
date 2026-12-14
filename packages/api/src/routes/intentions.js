import { Router } from "express";
import { dateParamsSchema, intentionsCreateSchema } from "@recount/shared/contracts";
import { supabaseAdmin } from "../db/client.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.post("/", requireAuth, validate(intentionsCreateSchema), async (req, res, next) => {
  try {
    const { date, goals } = req.validated;
    const { data, error } = await supabaseAdmin
      .from("intentions")
      .upsert(
        { user_id: req.user.id, date, goals },
        { onConflict: "user_id,date" }
      )
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ data });
  } catch (e) {
    next(e);
  }
});

router.get("/:date", requireAuth, validate(dateParamsSchema, "params"), async (req, res, next) => {
  try {
    const { date } = req.validated;
    const { data, error } = await supabaseAdmin
      .from("intentions")
      .select("*")
      .eq("user_id", req.user.id)
      .eq("date", date)
      .maybeSingle();

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ data: data ?? null });
  } catch (e) {
    next(e);
  }
});

export default router;
