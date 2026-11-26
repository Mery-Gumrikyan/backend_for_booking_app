require("dotenv").config();

const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const flightRoutes = require("./routes/flights");
const reservationRoutes = require("./routes/reservations");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/auth", authRoutes);
app.use("/flights", flightRoutes);
app.use("/reservations", reservationRoutes);
app.use("/flights/reservations", reservationRoutes);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
