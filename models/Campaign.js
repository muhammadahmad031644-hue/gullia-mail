const mongoose = require("mongoose");

const CampaignSchema = new mongoose.Schema({

    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    },

    name:{
        type:String,
        required:true
    },

    subject:{
        type:String,
        required:true
    },

    message:{
        type:String,
        required:true
    },

    mailbox:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Mailbox"
    },

    createdAt:{
        type:Date,
        default:Date.now
    }

});

module.exports = mongoose.model(
    "Campaign",
    CampaignSchema
);