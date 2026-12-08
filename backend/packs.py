# Regional deck packs. Add a new pack here + tag seed pets with its key.
PACKS = {
    "india": {
        "label": "india pack",
        "note": "indie dogs, colony cats & chai-stall dates",
        "countries": ["IN"],
        "timezones": ["Asia/Kolkata", "Asia/Calcutta"],
        "date_hint": ("set it in an indian neighbourhood: chai tapri at 6am, society park, kirana store, terrace, gully cricket, "
                      "marine drive, local train platform etc. light hinglish words are welcome (yaar, tapri, gully) but keep it readable."),
    },
}


def date_hint(*packs) -> str:
    for p in packs:
        if p in PACKS:
            return PACKS[p]["date_hint"] + "\n"
    return ""


def public_packs():
    return [{"key": k, "label": v["label"], "note": v["note"], "countries": v["countries"], "timezones": v["timezones"]} for k, v in PACKS.items()]
