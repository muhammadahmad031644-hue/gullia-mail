const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const multer = require("multer");
const csv = require("csv-parser");
const fs = require("fs");

require("dotenv").config();

const User = require("./models/User");
const Organization = require("./models/Organization");
const Mailbox = require("./models/Mailbox");
const Lead = require("./models/Lead");
const Campaign = require("./models/Campaign");
const EmailLog = require("./models/EmailLog");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const upload = multer({ dest: "uploads/" });

mongoose.connect(process.env.MONGO_URI)
.then(() => console.log("MongoDB Connected ✅"))
.catch(err => console.log("MongoDB Error:", err.message));

function authMiddleware(req, res, next){
  const authHeader = req.headers.authorization;

  if(!authHeader){
    return res.status(401).json({ message:"No token provided" });
  }

  const token = authHeader.split(" ")[1];

  try{
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();
  }catch(err){
    return res.status(401).json({ message:"Invalid token" });
  }
}

app.post("/api/register", async (req, res) => {
  try{
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });

    if(existingUser){
      return res.status(400).json({ message:"User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashedPassword
    });

    res.json({ success:true, user });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/login", async (req, res) => {
  try{
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if(!user){
      return res.status(400).json({ message:"User not found" });
    }

    const validPassword = await bcrypt.compare(password, user.password);

    if(!validPassword){
      return res.status(400).json({ message:"Invalid password" });
    }

    const token = jwt.sign(
      { id:user._id },
      process.env.JWT_SECRET,
      { expiresIn:"7d" }
    );

    res.json({ success:true, token, user });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/organizations", authMiddleware, async (req, res) => {
  try{
    const { name } = req.body;

    const organization = await Organization.create({
      name,
      owner:req.userId
    });

    res.json({ success:true, organization });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.get("/api/organizations", authMiddleware, async (req, res) => {
  try{
    const organizations = await Organization.find({ owner:req.userId });
    res.json({ success:true, organizations });
  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/mailboxes", authMiddleware, async (req, res) => {
  try{
    const { email, smtpHost, smtpPort, smtpUser, smtpPass } = req.body;

    const mailbox = await Mailbox.create({
      user:req.userId,
      email,
      smtpHost,
      smtpPort:Number(smtpPort),
      smtpUser,
      smtpPass
    });

    res.json({ success:true, mailbox });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.get("/api/mailboxes", authMiddleware, async (req, res) => {
  try{
    const mailboxes = await Mailbox.find({ user:req.userId });
    res.json({ success:true, mailboxes });
  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/leads", authMiddleware, async (req, res) => {
  try{
    const { name, email, company } = req.body;

    const lead = await Lead.create({
      user:req.userId,
      name,
      email,
      company
    });

    res.json({ success:true, lead });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.get("/api/leads", authMiddleware, async (req, res) => {
  try{
    const leads = await Lead.find({ user:req.userId });
    res.json({ success:true, leads });
  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/leads/import", authMiddleware, upload.single("csvfile"), async (req, res) => {
  try{
    if(!req.file){
      return res.status(400).json({ message:"CSV file required" });
    }

    const importedLeads = [];

    fs.createReadStream(req.file.path)
    .pipe(csv())
    .on("data", (row) => {
      const email = row.email || row.Email || row.EMAIL || row["Email Address"];
      const name = row.name || row.Name || row.NAME || row["Full Name"];
      const company = row.company || row.Company || row.COMPANY || row["Company Name"];

      if(email){
        importedLeads.push({
          user:req.userId,
          name:name || "",
          email,
          company:company || ""
        });
      }
    })
    .on("end", async () => {
      if(importedLeads.length > 0){
        await Lead.insertMany(importedLeads);
      }

      fs.unlinkSync(req.file.path);

      res.json({
        success:true,
        imported:importedLeads.length
      });
    });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/campaigns", authMiddleware, async (req, res) => {
  try{
    const { name, subject, message, mailbox } = req.body;

    const campaign = await Campaign.create({
      user:req.userId,
      name,
      subject,
      message,
      mailbox
    });

    res.json({ success:true, campaign });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.get("/api/campaigns", authMiddleware, async (req, res) => {
  try{
    const campaigns = await Campaign.find({ user:req.userId }).populate("mailbox");
    res.json({ success:true, campaigns });
  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.post("/api/campaigns/send/:id", authMiddleware, async (req, res) => {
  try{
    const campaign = await Campaign.findById(req.params.id).populate("mailbox");

    if(!campaign){
      return res.status(404).json({ message:"Campaign not found" });
    }

    const leads = await Lead.find({ user:req.userId });
    const mailbox = campaign.mailbox;

    const transporter = nodemailer.createTransport({
      host:mailbox.smtpHost,
      port:mailbox.smtpPort,
      secure:true,
      auth:{
        user:mailbox.smtpUser,
        pass:mailbox.smtpPass
      }
    });

    let sent = 0;
    let failed = 0;

    for(const lead of leads){
      try{
        const log = await EmailLog.create({
          user:req.userId,
          campaign:campaign._id,
          lead:lead._id,
          mailbox:mailbox._id,
          email:lead.email,
          status:"sent"
        });

        const trackingUrl = `http://localhost:${process.env.PORT}/track/open/${log._id}`;

        await transporter.sendMail({
          from:mailbox.email,
          to:lead.email,
          subject:campaign.subject,
          html:`
            <h2>${campaign.subject}</h2>
            <p>${campaign.message}</p>

            <img src="${trackingUrl}" width="1" height="1" style="display:none;" />

            <hr>
            <small>Sent via Gullia Mail</small>
          `
        });

        sent++;

      }catch(err){
        failed++;
      }
    }

    res.json({ success:true, sent, failed });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.get("/track/open/:logId", async (req, res) => {
  try{
    await EmailLog.findByIdAndUpdate(req.params.logId, {
      opened:true,
      openedAt:new Date(),
      status:"opened"
    });

    const pixel = Buffer.from(
      "R0lGODlhAQABAPAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==",
      "base64"
    );

    res.writeHead(200, {
      "Content-Type":"image/gif",
      "Content-Length":pixel.length,
      "Cache-Control":"no-store, no-cache, must-revalidate, proxy-revalidate"
    });

    res.end(pixel);

  }catch(err){
    res.status(200).end();
  }
});

app.get("/api/analytics", authMiddleware, async (req, res) => {
  try{
    const sent = await EmailLog.countDocuments({
      user:req.userId,
      status:"sent"
    });

    const opened = await EmailLog.countDocuments({
      user:req.userId,
      opened:true
    });

    const total = await EmailLog.countDocuments({
      user:req.userId
    });

    res.json({
      success:true,
      total,
      sent,
      opened
    });

  }catch(err){
    res.status(500).json({ message:err.message });
  }
});

app.listen(process.env.PORT, () => {
  console.log("Server running on port " + process.env.PORT);
});