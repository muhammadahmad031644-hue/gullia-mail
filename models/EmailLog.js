const mongoose = require("mongoose");

const EmailLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },

  campaign: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Campaign"
  },

  lead: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Lead"
  },

  mailbox: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Mailbox"
  },

  email: {
    type: String
  },

  status: {
    type: String,
    default: "sent"
  },

  opened: {
    type: Boolean,
    default: false
  },

  openedAt: {
    type: Date
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("EmailLog", EmailLogSchema);