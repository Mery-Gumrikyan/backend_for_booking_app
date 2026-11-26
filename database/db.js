const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "../data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const FLIGHTS_FILE = path.join(DATA_DIR, "flights.json");
const RESERVATIONS_FILE = path.join(DATA_DIR, "reservations.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile(filePath, defaultValue = []) {
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), "utf8");
      return defaultValue;
    }
    const content = fs.readFileSync(filePath, "utf8");
    return JSON.parse(content);
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return defaultValue;
  }
}

function writeJsonFile(filePath, data) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
  }
}

const users = readJsonFile(USERS_FILE, []);
const flights = readJsonFile(FLIGHTS_FILE, []);
const reservations = readJsonFile(RESERVATIONS_FILE, []);

const db = {
  // Users
  getUsers: () => users,
  findUserById: (id) => users.find((u) => u.id === Number(id)),
  findUserByEmail: (email) => users.find((u) => u.email === email),
  addUser: (user) => {
    users.push(user);
    writeJsonFile(USERS_FILE, users);
    return user;
  },

  // Flights
  getFlights: () => flights,
  findFlightById: (id) => flights.find((f) => f.id === Number(id)),
  addFlight: (flight) => {
    flights.push(flight);
    writeJsonFile(FLIGHTS_FILE, flights);
    return flight;
  },
  updateFlight: (id, updates) => {
    const flight = flights.find((f) => f.id === Number(id));
    if (flight) {
      Object.assign(flight, updates);
      writeJsonFile(FLIGHTS_FILE, flights);
    }
    return flight;
  },
  deleteFlight: (id) => {
    const index = flights.findIndex((f) => f.id === Number(id));
    if (index !== -1) {
      const removed = flights.splice(index, 1)[0];
      writeJsonFile(FLIGHTS_FILE, flights);
      return removed;
    }
    return null;
  },

  // Reservations
  getReservations: () => reservations,
  findReservationById: (id) => reservations.find((r) => r.id === Number(id)),
  getReservationsByUserId: (userId) =>
    reservations.filter((r) => r.userId === Number(userId)),
  addReservation: (reservation) => {
    reservations.push(reservation);
    writeJsonFile(RESERVATIONS_FILE, reservations);
    return reservation;
  },
  updateReservation: (id, updates) => {
    const reservation = reservations.find((r) => r.id === Number(id));
    if (reservation) {
      Object.assign(reservation, updates);
      writeJsonFile(RESERVATIONS_FILE, reservations);
    }
    return reservation;
  },
  deleteReservation: (id) => {
    const index = reservations.findIndex((r) => r.id === Number(id));
    if (index !== -1) {
      const removed = reservations.splice(index, 1)[0];
      writeJsonFile(RESERVATIONS_FILE, reservations);
      return removed;
    }
    return null;
  },
};

module.exports = db;
