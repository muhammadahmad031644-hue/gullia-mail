const mongoose = require("mongoose");

const MailboxSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  email: {
    type: String,
    required: true
  },
  smtpHost: {
    type: String,
    required: true
  },
  smtpPort: {
    type: Number,
    required: true
  },
  smtpUser: {
    type: String,
    required: true
  },
  smtpPass: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("Mailbox", MailboxSchema);