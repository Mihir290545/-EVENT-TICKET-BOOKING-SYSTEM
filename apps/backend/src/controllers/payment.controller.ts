import type { Request, Response } from 'express';
import * as paymentService from '../services/payment.service.js';

export async function initiateCheckout(req: Request, res: Response): Promise<void> {
  const result = await paymentService.initiateCheckout({
    userId: req.user!.id,
    eventId: req.body.eventId,
    tickets: req.body.tickets,
    attendeeName: req.body.attendeeName,
    attendeePhone: req.body.attendeePhone,
    attendeeEmail: req.body.attendeeEmail,
    ipAddress: req.ip,
  });
  res.status(201).json(result);
}

export async function verifyPayment(req: Request, res: Response): Promise<void> {
  const result = await paymentService.verifyPayment({
    userId: req.user!.id,
    bookingId: req.body.bookingId,
    orderId: req.body.orderId,
    paymentId: req.body.paymentId,
    signature: req.body.signature,
    ipAddress: req.ip,
  });
  res.status(200).json(result);
}

export async function failPayment(req: Request, res: Response): Promise<void> {
  const result = await paymentService.failOrCancelPayment({
    userId: req.user!.id,
    bookingId: req.body.bookingId,
    status: req.body.status,
    reason: req.body.reason,
    ipAddress: req.ip,
  });
  res.status(200).json(result);
}

export async function razorpayWebhook(req: Request, res: Response): Promise<void> {
  const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body);
  const signature = req.header('x-razorpay-signature');
  const webhookEventId = req.header('x-razorpay-event-id');

  const result = await paymentService.processRazorpayWebhook({
    rawBody,
    signature,
    webhookEventId,
  });
  res.status(200).json(result);
}

export async function getMyPayments(req: Request, res: Response): Promise<void> {
  const payments = await paymentService.getUserPayments(req.user!.id);
  res.status(200).json({ payments });
}

export async function testAuthorize(req: Request, res: Response): Promise<void> {
  const result = await paymentService.authorizeTestModePayment({
    userId: req.user!.id,
    bookingId: req.body.bookingId,
    orderId: req.body.orderId,
    outcome: req.body.outcome ?? 'SUCCESS',
    ipAddress: req.ip,
  });
  res.status(200).json(result);
}
