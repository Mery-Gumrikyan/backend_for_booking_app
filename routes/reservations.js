const express = require("express");
const authenticateToken = require("../middleware/authenticateToken");
const db = require("../database/db");

const router = express.Router();

// Create reservation
router.post("/", authenticateToken, (req, res) => {
  try {
    const {
      departureFlightId,
      returnFlightId,
      tripType,
      passengersCount,
      flightId,
      departureFlight: departureFlightBody,
      returnFlight: returnFlightBody,
    } = req.body;

    const depId =
      departureFlightId || flightId || (departureFlightBody && departureFlightBody.id);
    const retId =
      returnFlightId || (returnFlightBody && returnFlightBody.id);

    const count = Number(passengersCount);
    if (isNaN(count) || count < 1 || !Number.isInteger(count)) {
      return res.status(400).json({
        message: "Number of passengers must be a positive integer",
      });
    }

    if (!depId) {
      return res.status(400).json({
        message: "Departure flight ID is required",
      });
    }

    const type = tripType || (retId ? "roundTrip" : "oneWay");
    if (!["oneWay", "roundTrip"].includes(type)) {
      return res.status(400).json({
        message: "Trip type must be oneWay or roundTrip",
      });
    }

    if (type === "roundTrip" && !retId) {
      return res.status(400).json({
        message: "Return flight is required for round-trip reservation",
      });
    }

    // Find departure flight
    const departureFlight = db.findFlightById(depId);
    if (!departureFlight) {
      return res.status(404).json({
        message: "Departure flight not found",
      });
    }

    if (departureFlight.numberOfSeats < count) {
      return res.status(400).json({
        message: `Not enough seats available on departure flight (${departureFlight.numberOfSeats} remaining)`,
      });
    }

    // Find return flight if roundTrip
    let returnFlight = null;
    if (type === "roundTrip") {
      returnFlight = db.findFlightById(retId);
      if (!returnFlight) {
        return res.status(404).json({
          message: "Return flight not found",
        });
      }

      if (returnFlight.numberOfSeats < count) {
        return res.status(400).json({
          message: `Not enough seats available on return flight (${returnFlight.numberOfSeats} remaining)`,
        });
      }
    }

    // Deduct seats from flights
    db.updateFlight(departureFlight.id, {
      numberOfSeats: departureFlight.numberOfSeats - count,
    });

    if (returnFlight) {
      db.updateFlight(returnFlight.id, {
        numberOfSeats: returnFlight.numberOfSeats - count,
      });
    }

    // Calculate total price
    const depPrice = (departureFlight.ticketPrice || 0) * count;
    const retPrice = returnFlight ? (returnFlight.ticketPrice || 0) * count : 0;
    const totalPrice = depPrice + retPrice;

    const allReservations = db.getReservations();
    const nextId =
      allReservations.length > 0
        ? Math.max(...allReservations.map((r) => r.id)) + 1
        : 1;

    const reservation = {
      id: nextId,
      userId: req.user.id,
      userEmail: req.user.email,
      tripType: type,
      passengersCount: count,
      departureFlightId: departureFlight.id,
      returnFlightId: returnFlight ? returnFlight.id : null,
      departureFlight: {
        id: departureFlight.id,
        departureDestination: departureFlight.departureDestination,
        arrivalDestination: departureFlight.arrivalDestination,
        departureDateAndTime: departureFlight.departureDateAndTime,
        arrivalDateAndTime: departureFlight.arrivalDateAndTime,
        ticketPrice: departureFlight.ticketPrice,
        ticketCurrency: departureFlight.ticketCurrency,
      },
      returnFlight: returnFlight
        ? {
            id: returnFlight.id,
            departureDestination: returnFlight.departureDestination,
            arrivalDestination: returnFlight.arrivalDestination,
            departureDateAndTime: returnFlight.departureDateAndTime,
            arrivalDateAndTime: returnFlight.arrivalDateAndTime,
            ticketPrice: returnFlight.ticketPrice,
            ticketCurrency: returnFlight.ticketCurrency,
          }
        : null,
      totalPrice,
      ticketCurrency: departureFlight.ticketCurrency,
      status: "confirmed",
      createdAt: new Date().toISOString(),
    };

    db.addReservation(reservation);

    return res.status(201).json({
      message: "Reservation confirmed successfully",
      reservation,
    });
  } catch (error) {
    console.error("Error creating reservation:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// Get traveler's reservations
router.get("/my-reservations", authenticateToken, (req, res) => {
  try {
    const userReservations = db.getReservationsByUserId(req.user.id);
    const sorted = [...userReservations].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );

    return res.status(200).json({
      reservations: sorted,
    });
  } catch (error) {
    console.error("Error fetching reservations:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// Also support GET / for my reservations
router.get("/", authenticateToken, (req, res) => {
  try {
    const userReservations = db.getReservationsByUserId(req.user.id);
    const sorted = [...userReservations].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );

    return res.status(200).json({
      reservations: sorted,
    });
  } catch (error) {
    console.error("Error fetching reservations:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// Get reservation by id
router.get("/:id", authenticateToken, (req, res) => {
  try {
    const reservation = db.findReservationById(req.params.id);
    if (!reservation) {
      return res.status(404).json({
        message: "Reservation not found",
      });
    }

    if (
      reservation.userId !== req.user.id &&
      req.user.userRole !== "agent"
    ) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    return res.status(200).json({
      reservation,
    });
  } catch (error) {
    console.error("Error fetching reservation:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// Cancel reservation
router.delete("/:id", authenticateToken, (req, res) => {
  try {
    const reservation = db.findReservationById(req.params.id);
    if (!reservation) {
      return res.status(404).json({
        message: "Reservation not found",
      });
    }

    if (
      reservation.userId !== req.user.id &&
      req.user.userRole !== "agent"
    ) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    if (reservation.status === "cancelled") {
      return res.status(400).json({
        message: "Reservation is already cancelled",
      });
    }

    // Restore seats to flights
    const departureFlight = db.findFlightById(reservation.departureFlightId);
    if (departureFlight) {
      db.updateFlight(departureFlight.id, {
        numberOfSeats: departureFlight.numberOfSeats + reservation.passengersCount,
      });
    }

    if (reservation.returnFlightId) {
      const returnFlight = db.findFlightById(reservation.returnFlightId);
      if (returnFlight) {
        db.updateFlight(returnFlight.id, {
          numberOfSeats: returnFlight.numberOfSeats + reservation.passengersCount,
        });
      }
    }

    db.updateReservation(reservation.id, {
      status: "cancelled",
      cancelledAt: new Date().toISOString(),
    });

    return res.status(200).json({
      message: "Reservation cancelled successfully",
      reservation: {
        ...reservation,
        status: "cancelled",
      },
    });
  } catch (error) {
    console.error("Error cancelling reservation:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

module.exports = router;

