const mongoose = require('mongoose');

const OfflineLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  clientSyncId: {
    type: String,
    required: true,
  },
  actionType: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  payload: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  clientTimestamp: {
    type: Date,
    default: Date.now,
  },
  syncedAt: {
    type: Date,
    default: Date.now,
  },
});

OfflineLogSchema.index({ userId: 1, clientSyncId: 1 }, { unique: true });

module.exports = mongoose.model('OfflineLog', OfflineLogSchema);
