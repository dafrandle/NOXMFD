using System.Collections.Generic;

namespace NOXMFD
{
    // Why this file was added: TAC, the COUGAR layout's target page, scores how dangerous each enemy is.
    // Some of what that needs is only in the game and isn't in the telemetry frame, such as who
    // is jamming the player and who fired a missile. This is the one place that reads it, kept out of
    // TelemetryReader.cs because only TAC uses it.
    //
    // NOTHING CALLS THIS YET, and every collector below is a stub that reports NO DATA (null). TAC sees
    // that and uses its fallback for the value (cougar-tac-data.js, cougar-tac-shooter.js), so TAC works without this file.
    // To fill a stub in, replace its `null`, in any order. To switch the file on, send Collect's result
    // as the telemetry frame's "tac" value.
    //
    // Fair play (docs/jamming-contact-telemetry-hardening.md): /stream can be read by anyone at the
    // browser, so a value the game wouldn't show the pilot must not be sent at all. Collect applies
    // that for contacts: only ones the player's side has, and nothing about this moment for a contact
    // that is stale or while the picture is jammed. Shooter and Jamming have rules of their own.
    internal static class CougarTacData
    {
        internal static string Collect(Aircraft player, IReadOnlyList<Unit> units, IReadOnlyList<Missile>? incoming, bool pictureJammed)
        {
            var contacts = new List<CougarTacContact>();
            var missiles = new List<CougarTacMissile>();
            FactionHQ hq = player.NetworkHQ;
            if (hq != null)
            {
                foreach (Unit u in units)
                {
                    if (u == null || u.disabled || u is Missile) continue;
                    if (u.NetworkHQ == null || u.NetworkHQ == hq) continue;
                    if (!hq.TryGetKnownPosition(u, out GlobalPosition _)) continue;
                    bool current = !pictureJammed && hq.IsTargetPositionAccurate(u, 20f);
                    contacts.Add(new CougarTacContact
                    {
                        Id      = u.persistentID.Id,
                        Missiles = Missiles(u),
                        Gun     = HasGun(u),
                        Radar   = HasRadar(u),
                        Sight   = SightRange(u),
                        Clear   = pictureJammed ? null : ClearView(player, u),
                        Speed   = current ? Speed(u) : null,
                        Closing = current ? ClosingSpeed(player, u) : null,
                        Alt     = current ? Altitude(u) : null,
                        Seen    = SecondsSinceSeen(hq, u),
                        Jamming = IsJamming(player, u),
                    });
                }
                if (incoming != null)
                    foreach (Missile m in incoming)
                    {
                        if (m == null || m.disabled) continue;
                        GlobalPosition at = m.GlobalPosition();
                        missiles.Add(new CougarTacMissile { Id = m.persistentID.Id, X = at.x, Z = at.z, By = Shooter(hq, m), Weapon = WeaponName(m) });
                    }
            }
            return CougarTacWire.Json(contacts, missiles);
        }

        // ── Stubs ───────────────────────────────────────────────────────────────────────────────

        // Threat score: how soon a missile could hit, and "no weapons". Names only (WeaponInfo.weaponName,
        // as in the MISSILES table of cougar-tac-data.js, which has their speeds), for types that TAC's
        // table lacks, such as modded ones. From the type's default loadout
        // (AircraftParameters.DefaultPlayerLoadout), never what this enemy really carries, which the
        // pilot can't know. Ground units and ships: their own weapon stations. Leave out weapons with
        // WeaponInfo.effectiveness.antiAir under 0.75. Missile.CalcRange's no-escape distance isn't
        // needed: it only says whether the player could outrun a missile, and one is defeated by
        // maneuvering, which takes time.
        private static string[]? Missiles(Unit enemy) => null;   // NO DATA

        // Threat score: "in range" at gun distance, and "no weapons". From the same loadout.
        private static bool? HasGun(Unit enemy) => null;   // NO DATA

        // The radar symbol under a name. `enemy.radar is Radar`.
        private static bool? HasRadar(Unit enemy) => null;   // NO DATA

        // Stale contacts: how close the player has to be to see that it's gone. UnitDefinition.visibleRange.
        private static float? SightRange(Unit enemy) => null;   // NO DATA

        // Stale contacts: whether terrain blocks the view to the LAST KNOWN position. Don't test the
        // real one, because the answer would tell the pilot where the enemy isn't.
        private static bool? ClearView(Aircraft player, Unit enemy) => null;   // NO DATA

        // Threat score: speed, and closing speed (also part of "in range"). `enemy.speed`; closing
        // from both velocities along the line between them, so that altitude counts.
        private static float? Speed(Unit enemy) => null;   // NO DATA
        private static float? ClosingSpeed(Aircraft player, Unit enemy) => null;   // NO DATA

        // Threat score: distance. The frame has it for aircraft only (hsd), not ground units or ships.
        private static float? Altitude(Unit enemy) => null;   // NO DATA

        // Stale contacts: how far it can have moved. From TrackingInfo.lastSpottedTime.
        private static float? SecondsSinceSeen(FactionHQ hq, Unit enemy) => null;   // NO DATA

        // Threat score: "jamming you". The frame's pjb is always 0 while the picture is jammed, on
        // purpose: F6 in the hardening doc hides a jammer that isn't among the contacts. Answering
        // here undoes that for contacts the player already had, so decide that before filling it in.
        private static bool? IsJamming(Aircraft player, Unit enemy) => null;   // NO DATA

        // Threat score: "fired a missile at you". Missile.ownerID, but only when hq knows where the
        // shooter is; otherwise null, or the missile would give away an enemy nobody has found.
        private static uint? Shooter(FactionHQ hq, Missile missile) => null;   // NO DATA

        // Remembering what a type of aircraft can carry. Same rule as Shooter.
        private static string? WeaponName(Missile missile) => null;   // NO DATA
    }
}
