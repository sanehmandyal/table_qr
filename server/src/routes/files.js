import express from "express";
import mongoose from "mongoose";
import { getGridFsBucket } from "../config/db.js";

const router = express.Router();

router.get("/:id", async (req, res) => {
  try {
    const fileId = new mongoose.Types.ObjectId(req.params.id);
    const bucket = getGridFsBucket();
    const files = await bucket.find({ _id: fileId }).toArray();
    if (!files.length) return res.status(404).json({ error: "Image not found" });

    res.setHeader("Content-Type", files[0].contentType || "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    bucket.openDownloadStream(fileId).pipe(res);
  } catch {
    res.status(404).json({ error: "Invalid image id" });
  }
});

export default router;
