const express = require("express");
const authenticateToken = require("../middleware/authenticateToken");
const db = require("../database/db");

const router = express.Router();

router.post("/flights", authenticateToken, (req, res) => {
  if (req.user.userRole !== "agent") {
    return res.status(403).json({ message: "Only agents can add flights" });
  }

  const {
    departureDestination,
    arrivalDestination,
    departureDateAndTime,
    arrivalDateAndTime,
    ticketPrice,
    ticketCurrency,
    numberOfSeats,
  } = req.body;

  if (
    !departureDestination ||
    !arrivalDestination ||
    !departureDateAndTime ||
    !arrivalDateAndTime ||
    ticketPrice === undefined ||
    ticketPrice === null ||
    !ticketCurrency ||
    numberOfSeats === undefined ||
    numberOfSeats === null
  ) {
    return res.status(400).json({
      message: "All flight fields are required",
    });
  }

  if (departureDestination === arrivalDestination) {
    return res.status(400).json({
      message: "Departure and arrival destinations must be different",
    });
  }

  const price = Number(ticketPrice);
  const seats = Number(numberOfSeats);

  if (isNaN(price) || price <= 0) {
    return res.status(400).json({
      message: "Ticket price must be a positive number",
    });
  }

  if (isNaN(seats) || seats < 1 || !Number.isInteger(seats)) {
    return res.status(400).json({
      message: "Number of seats must be a positive integer",
    });
  }

  if (new Date(arrivalDateAndTime) <= new Date(departureDateAndTime)) {
    return res.status(400).json({
      message:
        "Arrival date and time must be later than departure date and time",
    });
  }

  const allFlights = db.getFlights();
  const nextId =
    allFlights.length > 0 ? Math.max(...allFlights.map((f) => f.id)) + 1 : 1;

  const flight = {
    id: nextId,
    departureDestination,
    arrivalDestination,
    departureDateAndTime,
    arrivalDateAndTime,
    ticketPrice: price,
    ticketCurrency,
    numberOfSeats: seats,
    createdBy: req.user.id,
  };

  db.addFlight(flight);

  return res.status(201).json({
    message: "Flight created successfully",
    flight,
  });
});

router.get("/flights", async (req, res) => {
  try {
    const {
      departureDestination,
      arrivalDestination,
      departureDate,
      returnDate,
      tripType,
      adults,
      children,
      infants,
    } = req.query;

    const adultsCount = Math.max(0, parseInt(adults, 10) || 0);
    const childrenCount = Math.max(0, parseInt(children, 10) || 0);
    const infantsCount = Math.max(0, parseInt(infants, 10) || 0);
    const totalPassengers = adultsCount + childrenCount + infantsCount;

    if (
      !departureDestination ||
      !arrivalDestination ||
      !departureDate ||
      totalPassengers < 1 ||
      !["oneWay", "roundTrip"].includes(tripType)
    ) {
      return res.status(400).json({
        message: "The search data is incorrect.",
      });
    }

    const departureFlights = db.getFlights().filter((flight) => {
      return (
        flight.departureDestination === departureDestination &&
        flight.arrivalDestination === arrivalDestination &&
        flight.departureDateAndTime.slice(0, 10) === departureDate &&
        flight.numberOfSeats >= totalPassengers
      );
    });

    if (departureFlights.length === 0) {
      return res.status(404).json({
        message: "No departure flights found",
      });
    }

    if (tripType === "oneWay") {
      return res.status(200).json({
        departureFlights,
        returnFlights: [],
      });
    }

    if (!returnDate || returnDate < departureDate) {
      return res.status(400).json({
        message: "The return date is incorrect.",
      });
    }

    const returnFlights = db.getFlights().filter((flight) => {
      return (
        flight.departureDestination === arrivalDestination &&
        flight.arrivalDestination === departureDestination &&
        flight.departureDateAndTime.slice(0, 10) === returnDate &&
        flight.numberOfSeats >= totalPassengers
      );
    });

    if (returnFlights.length === 0) {
      return res.status(404).json({
        message: "No return flights found",
      });
    }

    return res.status(200).json({
      departureFlights,
      returnFlights,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

router.get("/my-flights", authenticateToken, (req, res) => {
  if (req.user.userRole !== "agent") {
    return res.status(403).json({
      message: "Only agents can view their flights",
    });
  }

  const myFlights = db
    .getFlights()
    .filter((flight) => flight.createdBy === req.user.id);

 
  const sortedFlights = [...myFlights].sort((a, b) => (b.id || 0) - (a.id || 0));
  const total = sortedFlights.length;

 
  if (req.query.page !== undefined || req.query.limit !== undefined) {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 10);
    const startIndex = (page - 1) * limit;
    const paginatedFlights = sortedFlights.slice(startIndex, startIndex + limit);
    const hasMore = startIndex + limit < total;

    return res.status(200).json({
      flights: paginatedFlights,
      total,
      page,
      limit,
      hasMore,
    });
  }

  return res.status(200).json({
    flights: sortedFlights,
    total,
    page: 1,
    limit: total,
    hasMore: false,
  });
});

const handleEditFlight = (req, res) => {
  if (req.user.userRole !== "agent") {
    return res.status(403).json({ message: "Only agents can edit flights" });
  }

  const flightId = Number(req.params.id);
  const flight = db.findFlightById(flightId);

  if (!flight) {
    return res.status(404).json({ message: "Flight not found" });
  }

  if (Number(flight.createdBy) !== Number(req.user.id)) {
    return res.status(403).json({
      message: "You can only edit flights you have created",
    });
  }

  const {
    departureDestination,
    arrivalDestination,
    departureDateAndTime,
    arrivalDateAndTime,
    ticketPrice,
    ticketCurrency,
    numberOfSeats,
  } = req.body;

  const depCity = departureDestination || flight.departureDestination;
  const arrCity = arrivalDestination || flight.arrivalDestination;

  if (depCity === arrCity) {
    return res.status(400).json({
      message: "Departure and arrival destinations must be different",
    });
  }

  let price = flight.ticketPrice;
  if (ticketPrice !== undefined && ticketPrice !== null) {
    price = Number(ticketPrice);
    if (isNaN(price) || price <= 0) {
      return res.status(400).json({
        message: "Ticket price must be a positive number",
      });
    }
  }

  let seats = flight.numberOfSeats;
  if (numberOfSeats !== undefined && numberOfSeats !== null) {
    seats = Number(numberOfSeats);
    if (isNaN(seats) || seats < 1 || !Number.isInteger(seats)) {
      return res.status(400).json({
        message: "Number of seats must be a positive integer",
      });
    }
  }

  const depTime = departureDateAndTime || flight.departureDateAndTime;
  const arrTime = arrivalDateAndTime || flight.arrivalDateAndTime;

  if (new Date(arrTime) <= new Date(depTime)) {
    return res.status(400).json({
      message:
        "Arrival date and time must be later than departure date and time",
    });
  }

  const updates = {
    departureDestination: depCity,
    arrivalDestination: arrCity,
    departureDateAndTime: depTime,
    arrivalDateAndTime: arrTime,
    ticketPrice: price,
    ticketCurrency: ticketCurrency || flight.ticketCurrency,
    numberOfSeats: seats,
  };

  const updatedFlight = db.updateFlight(flight.id, updates);

  return res.status(200).json({
    message: "Flight updated successfully",
    flight: updatedFlight,
  });
};

const handleDeleteFlight = (req, res) => {
  if (req.user.userRole !== "agent") {
    return res.status(403).json({ message: "Only agents can delete flights" });
  }

  const flightId = Number(req.params.id);
  const flight = db.findFlightById(flightId);

  if (!flight) {
    return res.status(404).json({ message: "Flight not found" });
  }

  if (Number(flight.createdBy) !== Number(req.user.id)) {
    return res.status(403).json({
      message: "You can only delete flights you have created",
    });
  }

  db.deleteFlight(flight.id);

  return res.status(200).json({
    message: "Flight deleted successfully",
  });
};

router.put("/flights/:id", authenticateToken, handleEditFlight);
router.put("/:id", authenticateToken, handleEditFlight);
router.patch("/flights/:id", authenticateToken, handleEditFlight);
router.patch("/:id", authenticateToken, handleEditFlight);

router.delete("/flights/:id", authenticateToken, handleDeleteFlight);
router.delete("/:id", authenticateToken, handleDeleteFlight);

//this is only for testing
router.get("/test-flights", (req, res) => {
  res.json(db.getFlights());
});

module.exports = router;
