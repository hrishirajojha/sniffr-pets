def U(pid: str) -> str:
    return f"https://images.unsplash.com/photo-{pid}?w=800&q=80&auto=format&fit=crop"


Q = ["my most irrational fear", "i'm weirdly attracted to", "we'll get along if"]

# name, species, age, breed, photo id, bio, traits, looking_for, (fear, attracted, get_along), distance
RAW = [
    ("Biscuit", "dog", 3, "golden retriever", "1591160690555-5debfba289f0", "has never had a bad day. ever.\nit's honestly concerning.", ["cuddle monster", "loves car rides", "extremely food motivated"], "playdate", ("the vacuum. it knows what it did.", "anyone holding a tennis ball. anyone.", "you let me carry one (1) shoe around"), "2 backyards away"),
    ("Mochi", "cat", 5, "domestic shorthair", "1536589961747-e239b2abbec2", "i will knock your phone off the table\nand maintain eye contact.", ["judges you silently", "sleeps on your face", "scared of cucumbers"], "situationship", ("cucumbers. they appear without warning.", "the exact spot where the sun hits at 3pm", "you respect the 4-pets-then-bite rule"), "across the fence"),
    ("Sir Reginald", "reptile", 47, "sulcata tortoise", "1759013078954-b1e6bb04f35d", "slow burner. looking for something long-term.\nvery long-term.", ["professional napper", "extremely food motivated", "judges you silently"], "partner in crime", ("being rushed. i was here before your grandparents.", "hibiscus flowers and a firm warm rock", "you are free for the next 80 years"), "a 3-week walk away"),
    ("Pickle", "dog", 2, "pug", "1518020382113-a7e8fc38eac9", "breathes like a dial-up modem.\nloves like a golden retriever.", ["cuddle monster", "sleeps on your face", "hates baths"], "nap buddy", ("stairs. all of them.", "the sound of a cheese wrapper from 2 rooms away", "you don't mind snoring in surround sound"), "1 squirrel chase away"),
    ("Kevin", "fish", 1, "goldfish", "1522069169874-c58ec4b76be5", "3-second memory,\nso every date feels like the first.", ["extremely food motivated", "emotionally attached to one toy", "judges you silently"], "situationship", ("the little castle. wait, it's new? oh cool a castle", "the guy who taps on the glass. hate that i love it", "you keep feeding me. who are you? hi."), "one bowl over"),
    ("Bhalu", "dog", 6, "indie", "1657110605851-ebd3a5fcf650", "street smart. has beef with\nevery scooter in the colony.", ["barks at the delivery guy", "zoomies at 3am", "extremely food motivated"], "partner in crime", ("firecrackers. and the one guy with the blue scooter.", "parle-g biscuits and the chai stall uncle", "you back me up against the scooter"), "3 lamp posts away"),
    ("Waffles", "dog", 4, "golden retriever", "1693615775129-f2004d6e3e0b", "i smile when i'm guilty.\ni am always smiling.", ["steals socks", "cuddle monster", "loves car rides"], "treat-sharing", ("the ottoman that moved once in 2022", "socks with holes. the more holes the better", "you don't ask where the other sock went"), "2 parks over"),
    ("Cleo", "cat", 3, "orange tabby", "1638947693941-669835e07b4c", "shares one brain cell with every orange cat.\ntoday it's my turn.", ["zoomies at 3am", "scared of cucumbers", "extremely food motivated"], "playdate", ("my own reflection, every single time", "empty boxes, especially ones too small for me", "you understand that 4am is breakfast"), "the other side of the couch"),
    ("Milo", "cat", 7, "brown tabby", "1583795128727-6ec3642408f8", "inspects every delivery box with\ngovernment-level rigour.", ["judges you silently", "professional napper", "barks at the delivery guy"], "nap buddy", ("the doorbell. no one is allowed in. ever.", "the warm top of the wifi router", "you leave the cardboard box out for a week"), "4 sniffs down the street"),
    ("Iggy", "reptile", 4, "bearded dragon", "1651777000971-42922a2e12ad", "that one weird lizard.\ni do slow push-ups to intimidate salads.", ["judges you silently", "professional napper", "emotionally attached to one toy"], "situationship", ("the heat lamp turning off at night", "people who wear flowers on their head (me)", "you appreciate a good arm wave hello"), "1 basking rock away"),
    ("Ziggy", "reptile", 6, "bearded dragon", "1674484783245-4c065b84daa8", "won't chew your slippers.\nwill judge your tv choices.", ["judges you silently", "hates baths", "professional napper"], "nap buddy", ("crickets that fight back", "documentaries about other lizards", "you keep the thermostat at a spicy 38°c"), "a short zoomie away"),
    ("Noodle", "dog", 1, "golden puppy", "1611250282006-4484dd3fba6b", "new here. everything is amazing.\nwhat is grass. i love grass.", ["zoomies at 3am", "steals socks", "cuddle monster"], "playdate", ("my own tail when it follows me", "puddles. all puddles. especially muddy ones.", "you can survive being licked aggressively"), "next door (sorry)"),
    ("Professor Wiggles", "dog", 5, "mixed breed", "1724367236214-e4f50691c27c", "one ear up, one ear down.\nboth listening for the treat bag.", ["extremely food motivated", "judges you silently", "loves car rides"], "treat-sharing", ("the treat jar being empty (it happened once)", "the crinkle of any bag, anywhere, at any hour", "you split your sandwich 60/40 in my favour"), "across the fence"),
    ("Pepper", "dog", 4, "jack russell", "1561037404-61cd46aa615b", "small body, big plans.\nmost of them involve digging.", ["zoomies at 3am", "barks at the delivery guy", "steals socks"], "partner in crime", ("the garden hose when it's on", "holes. digging them. being in them.", "you don't mind a little dirt in the bed"), "2 backyards away"),
    ("Momo", "dog", 8, "shih tzu", "1629740067905-bd3f515aa739", "professional lap warmer.\nwill not be taking questions.", ["professional napper", "hates baths", "cuddle monster"], "nap buddy", ("the groomer. we do not speak of the groomer.", "anyone with a soft blanket and nowhere to be", "you understand walks are optional"), "the other side of the couch"),
    ("Dumpling", "dog", 3, "pug", "1517849845537-4d257902454a", "wears sweaters. has opinions.\nboth are mostly about snacks.", ["extremely food motivated", "sleeps on your face", "emotionally attached to one toy"], "treat-sharing", ("taking the sweater off. i live here now.", "the warm spot you just got up from", "you never throw away mr. squeaks"), "1 squirrel chase away"),
    ("Gerald", "dog", 9, "pug", "1765036884266-0828919aef5a", "retired. enjoys plants, sunbeams\nand ignoring my name.", ["professional napper", "judges you silently", "hates baths"], "nap buddy", ("loud teenagers and their skateboards", "a perfectly sunny patch of porch", "you walk slowly and mean it"), "3 lamp posts away"),
    ("Oreo", "cat", 2, "tuxedo cat", "1498100152307-ce63fd6c5424", "always dressed for a gala.\nbehaves like a raccoon.", ["zoomies at 3am", "steals socks", "judges you silently"], "partner in crime", ("the bathtub. what is it for. why is it wet.", "hair ties. i will collect them all.", "you don't check under the fridge"), "4 sniffs down the street"),
    ("Chai", "cat", 4, "tabby", "1559624989-7b9303bd9792", "fence walker. bird watcher.\npart-time neighbourhood gossip.", ["judges you silently", "zoomies at 3am", "extremely food motivated"], "situationship", ("the neighbour's cat. we have history.", "birds i will never, ever catch", "you let me in, then out, then in again"), "across the fence"),
    ("Saffron", "cat", 6, "abyssinian", "1759649210449-ae17c011e6b4", "ears like satellite dishes.\ni heard you open the cheese.", ["extremely food motivated", "judges you silently", "cuddle monster"], "treat-sharing", ("the moment the cheese goes back in the fridge", "people who make eye contact and then slowly blink", "you share. just the cheese. that's it."), "2 parks over"),
    ("Cotton", "rabbit", 2, "white lop", "1585110396000-c9ffd4e4b308", "soft. silent. will chew\nexactly one cable you need.", ["zoomies at 3am", "scared of cucumbers", "professional napper"], "playdate", ("sudden noises, shadows, the word 'boo'", "fresh coriander and phone chargers", "you appreciate a good binky (it's a happy jump)"), "a short zoomie away"),
    ("Earl Grey", "rabbit", 3, "netherland dwarf", "1609151354448-c4a53450c6e9", "fluffy outside, tiny landlord inside.\nthis log is mine.", ["judges you silently", "extremely food motivated", "hates baths"], "partner in crime", ("hawks. also leaves that look like hawks.", "anything that crunches", "you respect the log"), "1 log over"),
    ("Mango", "bird", 5, "green-cheeked conure", "1705603477954-bbab4feb1319", "loud for no reason.\nquiet for even less reason.", ["zoomies at 3am", "emotionally attached to one toy", "loves car rides"], "situationship", ("balloons. they float. why do they float.", "shiny buttons on your shirt", "you can handle a 6am concert"), "one window over"),
    ("Sunny", "bird", 3, "sun conure", "1771413105794-f15d1e9ed6c7", "comes as a pair with my sibling.\nwe are a package deal and a noise complaint.", ["cuddle monster", "zoomies at 3am", "extremely food motivated"], "treat-sharing", ("being apart from my sibling for 4 minutes", "millet sprays and warm necks", "you have two shoulders available"), "2 backyards away"),
    ("Captain Kiwi", "bird", 22, "amazon parrot", "1759828040387-046690a60b05", "knows 40 words. uses 3.\nall of them are your wifi password.", ["judges you silently", "barks at the delivery guy", "emotionally attached to one toy"], "partner in crime", ("the new mirror. who is that handsome bird.", "people who whistle badly", "you laugh at my microwave impression"), "3 lamp posts away"),
    ("Bubbles", "fish", 1, "betta", "1578507065211-1c4e99a5fd24", "dramatic fins. dramatic personality.\nplease don't put another mirror here.", ["judges you silently", "hates baths", "emotionally attached to one toy"], "situationship", ("my own reflection, which is clearly a rival", "the leaf hammock. it's very me.", "you never, ever tap the glass"), "one bowl over"),
    ("Nacho", "reptile", 3, "crested gecko", "1661481072791-1df445889e4b", "eyelashes on point.\ntongue usually out. it's a whole look.", ["zoomies at 3am", "extremely food motivated", "judges you silently"], "playdate", ("the spray bottle. i love it. i fear it.", "mashed banana, frankly", "you don't mind me licking my own eyeballs"), "a short zoomie away"),
    ("Pumpkin", "reptile", 2, "leopard gecko", "1588271174559-1f5dc8750e5f", "always smiling. not because i'm happy,\nmy face just does that.", ["professional napper", "sleeps on your face", "scared of cucumbers"], "nap buddy", ("crickets that stare back", "soft blankets and warm hands", "you let me nap in your hoodie pocket"), "the other side of the couch"),
    ("Potato", "other", 2, "guinea pig", "1533152162573-93ad94eb20f6", "makes a squeak every time the fridge opens.\nit's a lifestyle.", ["extremely food motivated", "cuddle monster", "scared of cucumbers"], "treat-sharing", ("the fridge closing without a carrot coming out", "carrots. that's it. carrots.", "you split the carrot evenly. i'm watching."), "4 sniffs down the street"),
    ("Toast", "dog", 4, "corgi", "1597633425046-08f5110420b5", "tiny legs. huge ambition.\nwill herd your guests into the kitchen.", ["loves car rides", "zoomies at 3am", "extremely food motivated"], "playdate", ("the couch being slightly too high", "a crowd of people who need organising", "you let me sit in the front seat"), "2 parks over"),
]


DESI = [
    ("Sheru", "dog", 4, "indie", "1592487919110-542826ef2404", "society's unofficial security guard.\nsalary: 2 rotis and one head pat.", ["barks at the delivery guy", "professional napper", "extremely food motivated"], "partner in crime", ("the diwali week. all seven days of it.", "the watchman's plastic chair, specifically", "you respect that the gate is my territory"), "near the society gate"),
    ("Kaalu", "cat", 3, "colony cat", "1716640015450-198e7366f38e", "black cat. no, i'm not bad luck.\nthe aunties just need a reason.", ["judges you silently", "zoomies at 3am", "scared of cucumbers"], "situationship", ("aunty with the broom on the 2nd floor", "drying clothes on the terrace. i will walk on them.", "you don't cross the road when you see me"), "2 gullies away"),
    ("Rani", "cat", 5, "colony tabby", "1594556035633-94c28a92de37", "runs the colony cat committee.\nmeetings at 11pm, attendance compulsory.", ["judges you silently", "extremely food motivated", "cuddle monster"], "treat-sharing", ("the new building's water tank cleaning day", "the fish wala's cycle bell", "you bring dahi rice to the meeting"), "3rd floor, B-wing"),
    ("Chotu", "dog", 2, "indie", "1512728881812-4690c2953d4f", "small, spotted, chronically hopeful.\nwill follow you home. already have.", ["cuddle monster", "loves car rides", "steals socks"], "playdate", ("the pressure cooker whistle", "kids coming back from school with tiffin boxes", "you share your vada pav. half is fine."), "outside the kirana store"),
    ("Motu", "dog", 7, "indie", "1676937871661-c70365af833d", "naps on the warmest patch of road\nand dares the traffic to say something.", ["professional napper", "hates baths", "judges you silently"], "nap buddy", ("monsoon puddles. i am a dry-weather dog.", "freshly laid concrete. it's warm.", "you nap first and ask questions never"), "behind the chai tapri"),
    ("Laddoo", "dog", 3, "indie", "1791896694808-24f82baa94ba", "sleeps on rice sacks at the market.\nshopkeepers have stopped arguing.", ["professional napper", "extremely food motivated", "cuddle monster"], "nap buddy", ("the market closing on monday", "the sound of a samosa being fried", "you understand that sacks are beds"), "one auto ride away"),
    ("Mithu", "bird", 4, "rose-ringed parakeet", "1606383069718-104a95938112", "knows exactly one word: 'mithu'.\nsays it with full confidence.", ["zoomies at 3am", "emotionally attached to one toy", "barks at the delivery guy"], "situationship", ("the crow gang on the neighbour's antenna", "green chillies, the spicier the better", "you hum old bollywood songs in the morning"), "the mango tree across the road"),
    ("Tiger", "cat", 4, "colony tabby", "1617461122607-60ab91150a7d", "guards the medical shop shutter.\nhas never been paid. doesn't care.", ["judges you silently", "professional napper", "hates baths"], "partner in crime", ("the shutter going up at 9am sharp", "the shopkeeper's stool after he leaves", "you don't touch my tail, ever"), "outside the kirana store"),
    ("Bunty", "dog", 3, "indie", "1709497083548-b6669f390b64", "comes with a best friend, babli.\nwe chase the same scooters. relationship goals.", ["barks at the delivery guy", "zoomies at 3am", "loves car rides"], "partner in crime", ("the municipality van. we know what it is.", "the guy who throws parle-g from his balcony", "you can keep up during scooter season"), "across the nala"),
    ("Rocky", "dog", 5, "indie", "1663377707829-228baf571581", "chills outside the dhaba every night.\nfull-time vibe, part-time guard.", ["extremely food motivated", "professional napper", "cuddle monster"], "treat-sharing", ("the dhaba being closed on tuesdays", "leftover tandoori roti, slightly burnt", "you're okay with dinner at 11:30pm"), "behind the chai tapri"),
    ("Kalia", "dog", 6, "indie", "1652377633151-e1ef898b212e", "sleeps on the divider like it's a\nfive-star hotel. it is, to me.", ["professional napper", "judges you silently", "hates baths"], "nap buddy", ("honking. so much honking.", "the shade from the gulmohar tree", "you don't mind traffic as background music"), "2 gullies away"),
]


OWNERS = ["maya", "jonah", "priya", "sam", "lea", "omar", "nina", "theo", "zara", "felix", "ines", "kai", "ruth", "dev", "ana"]
DESI_OWNERS = ["ananya", "rohan", "meera", "kabir", "ishita", "arjun", "sana", "vikram", "tara", "aditya", "neha"]


def seed_pets():
    pets = []
    for i, r in enumerate(RAW):
        name, species, age, breed, pid, bio, traits, lf, answers, dist = r
        pets.append({
            "id": f"seed{i + 1:02d}",
            "name": name,
            "species": species,
            "age": age,
            "breed": breed,
            "photo_url": U(pid),
            "cutout": False,
            "bio": bio,
            "traits": traits,
            "looking_for": lf,
            "prompts": [{"q": q, "a": a} for q, a in zip(Q, answers)],
            "distance": dist,
            "is_seed": True,
            "pack": "india" if name == "Bhalu" else None, "owner_name": OWNERS[i % len(OWNERS)],
            "sniffs": 40 + (i * 37) % 260,
            "super_treats": 3 + (i * 11) % 40,
            "matches": 8 + (i * 13) % 70,
            "seed_weekly": 5 + (i * 29) % 90,
        })
    for i, r in enumerate(DESI):
        name, species, age, breed, pid, bio, traits, lf, answers, dist = r
        pets.append({
            "id": f"desi{i + 1:02d}", "name": name, "species": species, "age": age, "breed": breed, "photo_url": U(pid),
            "cutout": False, "bio": bio, "traits": traits, "looking_for": lf, "prompts": [{"q": q, "a": a} for q, a in zip(Q, answers)],
            "distance": dist, "is_seed": True, "pack": "india", "owner_name": DESI_OWNERS[i % len(DESI_OWNERS)], "sniffs": 30 + (i * 41) % 220, "super_treats": 2 + (i * 7) % 30,
            "matches": 5 + (i * 17) % 60, "seed_weekly": 8 + (i * 23) % 80,
        })
    return pets
