import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2025-02-24.acacia', // Latest TS supported Stripe version will be determined dynamically or fallback to default
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { sessionId } = body;

    if (!sessionId) {
      return NextResponse.json({ error: 'Missing sessionId.' }, { status: 400 });
    }

    // 1. Fetch Session Details
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('status, duration_hours, tutor_id')
      .eq('id', sessionId)
      .single();

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
    }

    if (session.status === 'paid_out') {
      return NextResponse.json(
        { error: 'Tutor has already been paid for this session.' },
        { status: 409 }
      );
    }

    if (session.status !== 'completed') {
      return NextResponse.json(
        { error: 'Session must be marked as completed before payout can be processed.' },
        { status: 400 }
      );
    }

    // 2. Fetch Tutor Profile & Stripe Account ID
    const { data: tutor, error: tutorError } = await supabase
      .from('tutor_profiles')
      .select('hourly_rate_cents, stripe_account_id')
      .eq('user_id', session.tutor_id)
      .single();

    if (tutorError || !tutor) {
      return NextResponse.json({ error: 'Tutor data not found.' }, { status: 404 });
    }

    if (!tutor.stripe_account_id) {
      return NextResponse.json(
        { error: 'Tutor does not have a connected Stripe account.' },
        { status: 400 }
      );
    }

    // 3. Calculate Payout
    // payoutAmountCents is exactly what AcademyNook owes the tutor.
    // The 15% platform fee was added ON TOP of this amount for the parents to pay (Phase 4/5).
    const payoutAmountCents = Math.round(tutor.hourly_rate_cents * session.duration_hours);

    // 4. Execute Stripe Transfer
    const transfer = await stripe.transfers.create({
      amount: payoutAmountCents,
      currency: 'usd',
      destination: tutor.stripe_account_id,
      metadata: {
        session_id: sessionId,
      },
    });

    // 5. State Update: Prevent Double Payouts
    const { error: updateError } = await supabase
      .from('sessions')
      .update({ status: 'paid_out' })
      .eq('id', sessionId);

    if (updateError) {
      console.error('Failed to update session status after transfer:', updateError);
      // NOTE: The transfer succeeded, so we log the error but don't fail the client request entirely.
      // In a true production environment, we would use Stripe Webhooks to guarantee this DB update.
    }

    return NextResponse.json({
      success: true,
      transferId: transfer.id,
      payoutAmountCents,
      destination: tutor.stripe_account_id,
    });

  } catch (error) {
    console.error('Stripe Payout Error:', error);
    return NextResponse.json(
      { error: 'Internal server error processing Stripe Connect transfer.' },
      { status: 500 }
    );
  }
}
