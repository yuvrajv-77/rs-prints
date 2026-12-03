import { Injectable } from '@nestjs/common';
import {
  RequestContext,
  Order,
  UserInputError,
  PaymentMethodService,
} from '@vendure/core';
import Razorpay from 'razorpay';

export interface RazorpayOrderData {
  id: string;
  amount: number;
  currency: string;
  keyId: string;
}

@Injectable()
export class RazorpayService {
  constructor(private paymentMethodService: PaymentMethodService) {}

  private async resolveCredentials(
    ctx: RequestContext,
  ): Promise<{ keyId: string; keySecret: string }> {
    let dashboardKeyId = '';
    let dashboardKeySecret = '';

    try {
      const activeMethods =
        await this.paymentMethodService.getActivePaymentMethods(ctx);
      const razorpayMethod = activeMethods.find(
        (pm) => pm.handler?.code === 'razorpay' || pm.code === 'razorpay',
      );
      const args = razorpayMethod?.handler?.args || [];
      dashboardKeyId =
        args.find((a) => a.name === 'keyId')?.value?.trim() || '';
      dashboardKeySecret =
        args.find((a) => a.name === 'keySecret')?.value?.trim() || '';
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        'Failed to read Razorpay credentials from PaymentMethod:',
        msg,
      );
    }

    const keyId =
      dashboardKeyId || (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret =
      dashboardKeySecret || (process.env.RAZORPAY_KEY_SECRET || '').trim();

    return { keyId, keySecret };
  }

  async createRazorpayOrder(
    ctx: RequestContext,
    order: Order,
  ): Promise<RazorpayOrderData> {
    if (!order || !order.lines || order.lines.length === 0) {
      throw new UserInputError(
        'Cannot create Razorpay order for an empty cart',
      );
    }

    const { keyId, keySecret } = await this.resolveCredentials(ctx);
    const isPlaceholder =
      !keyId ||
      keyId === 'rzp_test_placeholder' ||
      keyId.includes('placeholder') ||
      !keySecret ||
      keySecret === 'placeholder_secret' ||
      keySecret.startsWith('placeholder');

    const amountInPaise = Math.round(order.totalWithTax);

    // If real Razorpay credentials are provided, invoke Razorpay API
    if (!isPlaceholder) {
      try {
        const instance = new Razorpay({
          key_id: keyId,
          key_secret: keySecret,
        });

        const rzpOrder = await instance.orders.create({
          amount: amountInPaise,
          currency: 'INR',
          receipt: order.code,
          notes: {
            orderCode: order.code,
            orderId: order.id.toString(),
          },
        });

        return {
          id: rzpOrder.id,
          amount: Number(rzpOrder.amount),
          currency: rzpOrder.currency,
          keyId,
        };
      } catch (err: unknown) {
        const errMsg =
          (err as { error?: { description?: string }; message?: string })?.error
            ?.description ||
          (err instanceof Error ? err.message : String(err));
        console.error('Razorpay API order creation failed:', errMsg);
        throw new UserInputError(
          `Razorpay order creation failed: ${errMsg || 'Invalid Razorpay credentials or gateway error'}`,
        );
      }
    }

    // Safe development simulation fallback when using placeholder keys
    return {
      id: `order_mock_${Date.now()}_${order.code}`,
      amount: amountInPaise,
      currency: 'INR',
      keyId: keyId || 'rzp_test_placeholder',
    };
  }
}
