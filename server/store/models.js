// Mongoose modelleri (şemalar). Bağlantı bilgisi burada YOKTUR; yalnızca backend kullanır.
module.exports = function createModels(mongoose) {
  const { Schema } = mongoose, Mixed = Schema.Types.Mixed, opt = { versionKey: false, minimize: false };
  const def = (name, fields, indexes) => { if (mongoose.models && mongoose.models[name]) return mongoose.models[name]; const s = new Schema(fields, opt); (indexes || []).forEach(i => s.index(i[0], i[1] || {})); return mongoose.model(name, s); };
  const kv = name => def(name, { key: { type: String, required: true, unique: true }, data: { type: Mixed, default: {} } });
  return {
    User: def('User', { uid: { type: String, required: true, unique: true }, pid: { type: String, required: true, unique: true }, username: { type: String, required: true }, usernameLower: { type: String, required: true, index: true },
      passwordHash: { type: String, default: null }, trophies: { type: Number, default: 0, min: 0 }, wins: { type: Number, default: 0 }, losses: { type: Number, default: 0 }, games: { type: Number, default: 0 },
      cards: { type: [String], default: [] }, createdAt: { type: Date, default: Date.now }, lastLogin: { type: Date, default: null }, status: { type: String, enum: ['active', 'banned'], default: 'active' }, extra: { type: Mixed, default: {} } }),
    Ban: def('Ban', { banId: { type: String, required: true, unique: true }, userPid: { type: String, required: true, index: true }, userName: String, reason: String, type: { type: String, enum: ['temporary', 'permanent'] },
      startedAt: Date, endsAt: { type: Date, default: null }, byAdminId: String, byAdminName: String, status: { type: String, enum: ['active', 'expired', 'revoked'], index: true }, revokedAt: Date, revokedBy: String, revokeReason: String, extra: { type: Mixed, default: {} } }),
    ModerationLog: def('ModerationLog', { adminId: String, adminName: String, targetId: { type: String, index: true }, targetName: String, action: String, details: String, category: { type: String, index: true }, createdAt: { type: Date, default: Date.now, index: true } }),
    TrophyTransaction: def('TrophyTransaction', { userId: { type: String, index: true }, userName: String, before: Number, delta: Number, after: Number, reason: String, mode: String, adminId: String, adminName: String, createdAt: { type: Date, default: Date.now, index: true } }),
    Card: def('Card', { cardId: { type: String, required: true, unique: true }, name: String, rarity: String, cost: Number, damage: Number, hp: Number, type: String, level: { type: Number, default: 1 }, traits: { type: Mixed, default: {} }, description: String }),
    Deck: def('Deck', { userUid: { type: String, required: true, unique: true }, userPid: String, cards: [String], createdAt: Date, updatedAt: Date }),
    Match: def('Match', { matchId: { type: String, required: true, index: true }, mode: String, players: { type: Mixed, default: [] }, playerPids: { type: [String], index: true }, cardsUsed: { type: Mixed, default: [] }, winnerTeam: Number, result: String, crowns: [Number], duration: Number, createdAt: { type: Date, default: Date.now, index: true } }),
    DraftMatch: def('DraftMatch', { matchId: { type: String, required: true, index: true }, playerPids: { type: [String], index: true }, pool: [String], pickOrder: { type: Mixed, default: [] }, picks: { type: Mixed, default: [] }, pickTimes: [Number], result: { type: Mixed, default: null }, createdAt: { type: Date, default: Date.now, index: true } }),
    Notification: def('Notification', { nid: { type: String, required: true, unique: true }, userUid: { type: String, required: true, index: true }, title: String, body: String, type: String, data: { type: Mixed, default: null }, read: { type: Boolean, default: false }, done: { type: Boolean, default: false }, createdAt: { type: Date, default: Date.now } }),
    Clan: kv('Clan'), Season: kv('Season'), Replay: kv('Replay'), Report: kv('Report'), Appeal: kv('Appeal'), Meta: kv('Meta')
  };
};
