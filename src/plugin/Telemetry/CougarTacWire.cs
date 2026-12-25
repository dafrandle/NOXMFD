using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace NOXMFD
{
    // Why this file was added: TAC, the COUGAR layout's target page, scores how dangerous each enemy is,
    // and the telemetry frame doesn't carry everything that needs. These types hold what's missing, in
    // a block of its own, so that no existing telemetry type, value, or page has to change for TAC.
    // It's apart from CougarTacData.cs, which reads the game, so that it can be tested without the game.

    // One enemy. null = NO DATA: TAC then uses its fallback. That differs from "none": Gun = false
    // says it has no gun that can hit an aircraft, null says nobody has looked. Never send a guess.
    internal struct CougarTacContact
    {
        public uint   Id;        // Unit.persistentID.Id, the same id as in the frame's contacts
        // About the type: safe to send for any contact the player has, stale or not.
        public string[]? Missiles;   // display names of the missiles it carries against aircraft; empty = none
        public bool?  Gun;       // has a gun that can hit an aircraft
        public bool?  Radar;     // carries a radar
        public float? Sight;     // how far away it can be seen by eye, meters
        // About this moment.
        public bool?  Clear;     // nothing blocks the view between the player and its last known position
        public float? Speed;     // m/s
        public float? Closing;   // m/s toward the player, negative when separating
        public float? Alt;       // altitude, meters
        public float? Seen;      // seconds since the player's side last saw it
        public bool?  Jamming;   // is jamming the player now
    }

    // One missile flying at the player.
    internal struct CougarTacMissile
    {
        public uint    Id;       // the missile's own persistentID.Id
        public float   X, Z;     // world position, same space as the frame's contacts
        public uint?   By;       // who fired it
        public string? Weapon;   // its display name, to remember what that type of aircraft can carry
    }

    // The JSON form, read by src/web/shell/cougar/tgt/cougar-tac-data.js. NO DATA is
    // reported by leaving the value out, and a contact with nothing but NO DATA is left out as well. BCL-only, like CougarFrameLogic.
    internal static class CougarTacWire
    {
        internal static string Json(IList<CougarTacContact> contacts, IList<CougarTacMissile> missiles)
        {
            var sb = new StringBuilder("{\"c\":[");
            int start = sb.Length;
            foreach (CougarTacContact c in contacts)
            {
                var one = new StringBuilder();
                Names(one, "msl", c.Missiles);
                Flag(one, "gun", c.Gun);
                Flag(one, "radar", c.Radar);
                Num(one, "sight", c.Sight);
                Flag(one, "clear", c.Clear);
                Num(one, "spd", c.Speed);
                Num(one, "cls", c.Closing);
                Num(one, "alt", c.Alt);
                Num(one, "seen", c.Seen);
                Flag(one, "jam", c.Jamming);
                if (one.Length == 0) continue;
                if (sb.Length > start) sb.Append(',');
                sb.Append("{\"id\":").Append(c.Id).Append(one).Append('}');
            }
            sb.Append("],\"m\":[");
            start = sb.Length;
            foreach (CougarTacMissile m in missiles)
            {
                if (!Finite(m.X) || !Finite(m.Z)) continue;
                if (sb.Length > start) sb.Append(',');
                sb.Append("{\"id\":").Append(m.Id);
                Num(sb, "x", m.X);
                Num(sb, "z", m.Z);
                if (m.By.HasValue) sb.Append(",\"by\":").Append(m.By.Value);
                if (!string.IsNullOrEmpty(m.Weapon))
                    sb.Append(",\"n\":\"").Append(JsonLite.EscapeJson(m.Weapon!)).Append('"');
                sb.Append('}');
            }
            return sb.Append("]}").ToString();
        }

        // NaN and Infinity aren't JSON: one would break the whole frame, so it counts as not known.
        private static bool Finite(float v) => !float.IsNaN(v) && !float.IsInfinity(v);

        private static void Num(StringBuilder sb, string key, float? v)
        {
            if (v.HasValue && Finite(v.Value))
                sb.Append(",\"").Append(key).Append("\":").Append(v.Value.ToString("0.0", CultureInfo.InvariantCulture));
        }

        private static void Names(StringBuilder sb, string key, string[]? v)
        {
            if (v == null) return;
            sb.Append(",\"").Append(key).Append("\":[");
            for (int i = 0; i < v.Length; i++)
                sb.Append(i > 0 ? ",\"" : "\"").Append(JsonLite.EscapeJson(v[i])).Append('"');
            sb.Append(']');
        }

        private static void Flag(StringBuilder sb, string key, bool? v)
        {
            if (v.HasValue) sb.Append(",\"").Append(key).Append("\":").Append(v.Value ? "true" : "false");
        }
    }
}
