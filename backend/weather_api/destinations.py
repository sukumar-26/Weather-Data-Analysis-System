"""Curated Indian travel destinations. Sources are displayed in the application."""

DESTINATIONS = [
    dict(id="araku", name="Araku Valley", state="Andhra Pradesh", category="Hills",
         latitude=18.3272, longitude=82.8763, season="October to March",
         description="Explore the Eastern Ghats, coffee plantations and the region's tribal heritage.",
         activities=["Coffee plantations", "Tribal Museum", "Valley viewpoints"],
         source="https://www.incredibleindia.gov.in/en/andhra-pradesh/visakhapatnam/discovering-the-unspoiled-beauty-of-visakhapatnam"),
    dict(id="borra", name="Borra Caves", state="Andhra Pradesh", category="Nature",
         latitude=18.2771, longitude=83.0392, season="Cooler months",
         description="Discover limestone formations and cave chambers in the Ananthagiri hills.",
         activities=["Cave exploration", "Hill scenery"],
         source="https://www.incredibleindia.gov.in/en/andhra-pradesh/visakhapatnam/borra-caves"),
    dict(id="munnar", name="Munnar", state="Kerala", category="Hills",
         latitude=10.0889, longitude=77.0595, season="November to February",
         description="Visit a Western Ghats hill station surrounded by tea gardens and scenic valleys.",
         activities=["Tea gardens", "Anayirangal", "Hill viewpoints"],
         source="https://www.keralatourism.org/destination/munnar/202/"),
    dict(id="palolem", name="Palolem Beach", state="Goa", category="Beach",
         latitude=15.0100, longitude=74.0232, season="November to February",
         description="Enjoy a palm-lined crescent beach in South Goa, with coastal walks and bay views.",
         activities=["Beach walks", "Kayaking when conditions permit", "Sunset views"],
         source="https://www.incredibleindia.gov.in/en/goa/goa/palolem-beach"),
    dict(id="coringa", name="Coringa Wildlife Sanctuary", state="Andhra Pradesh", category="Wildlife",
         latitude=16.7820, longitude=82.2360, season="Cooler months",
         description="Explore the mangrove landscape near Kakinada and look for wetland birds.",
         activities=["Mangrove walks", "Birdwatching"],
         source="https://www.incredibleindia.gov.in/en/festivals-and-events/andhra-pradesh/coringa-mangrove-festival"),
]
BY_ID = {place["id"]: place for place in DESTINATIONS}
CATEGORIES = {"Hills", "Nature", "Beach", "Wildlife"}
