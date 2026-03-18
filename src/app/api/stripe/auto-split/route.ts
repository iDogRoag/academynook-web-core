import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { sessionId } = body;

    if (!sessionId) {
      return NextResponse.json(
        { error: 'Invalid input. Please provide a sessionId.' },
        { status: 400 }
      );
    }

    // 0. Idempotency Check: Prevent double-billing
    const { data: existingLedgers, error: existingError } = await supabase
      .from('ledger_entries')
      .select('id')
      .eq('session_id', sessionId)
      .limit(1);

    if (existingError) {
      console.error('Idempotency DB Error:', existingError);
      return NextResponse.json({ error: 'Database error checking idempotency.' }, { status: 500 });
    }

    if (existingLedgers && existingLedgers.length > 0) {
      return NextResponse.json(
        { error: 'Ledger entries already exist for this session.' },
        { status: 409 }
      );
    }

    // 1. Fetch Session
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('group_id, tutor_id, duration_hours')
      .eq('id', sessionId)
      .single();

    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Session not found.' },
        { status: 404 }
      );
    }

    // 2. Fetch Tutor Profile
    const { data: tutorProfile, error: tutorError } = await supabase
      .from('tutor_profiles')
      .select('hourly_rate_cents')
      .eq('user_id', session.tutor_id)
      .single();

    if (tutorError || !tutorProfile) {
       return NextResponse.json(
        { error: 'Tutor profile not found.' },
        { status: 404 }
      );
    }

    // 3. Fetch Group Members
    const { data: groupMembers, error: groupError } = await supabase
      .from('group_members')
      .select('parent_id')
      .eq('group_id', session.group_id);

    if (groupError || !groupMembers || groupMembers.length === 0) {
      return NextResponse.json(
        { error: 'No members found in this group.' },
        { status: 400 }
      );
    }

    const studentCount = groupMembers.length;
    const sessionCostInCents = tutorProfile.hourly_rate_cents * session.duration_hours;

    // 4. Calculate Split 
    const baseSplitInCents = Math.round(sessionCostInCents / studentCount);
    const FEE_PERCENTAGE = 0.15;
    const trustAndSupportFeeInCents = Math.round(baseSplitInCents * FEE_PERCENTAGE);
    const totalDueInCents = baseSplitInCents + trustAndSupportFeeInCents;

    // 5. Fetch Parent Wallets for Corporate Vouchers
    const parentIds = groupMembers.map(m => m.parent_id);
    const { data: usersData, error: usersError } = await supabase
      .from('users')
      .select('id, wallet_balance_cents')
      .in('id', parentIds);
      
    if (usersError) {
      console.error('Wallets DB Error:', usersError);
      return NextResponse.json({ error: 'Failed to fetch user wallets.' }, { status: 500 });
    }
    
    // Create quick lookup map for wallet balances
    const walletMap = new Map(usersData?.map(u => [u.id, u.wallet_balance_cents || 0]));

    // 6. Map Ledger Entries and apply Corporate Interceptor logic
    const ledgerInserts = await Promise.all(
      groupMembers.map(async (member) => {
        const walletBalance = walletMap.get(member.parent_id) || 0;
        let isVoucherApplied = false;
        let paymentStatus = 'pending';

        // Check if wallet can fully cover the Total Due
        if (walletBalance >= totalDueInCents) {
          isVoucherApplied = true;
          paymentStatus = 'paid_via_voucher';
          
          // Deduct from user wallet immediately using secure RPC
          const { error: rpcError } = await supabase.rpc('deduct_wallet', { 
            user_id: member.parent_id, 
            amount: totalDueInCents 
          });

          if (rpcError) {
            console.error(`Voucher deduction failed for ${member.parent_id}:`, rpcError);
            // If the deduction fails, fallback to pending so the user is prompted to pay normally
            isVoucherApplied = false;
            paymentStatus = 'pending';
          }
        }

        return {
          session_id: sessionId,
          parent_id: member.parent_id,
          amount_due_cents: baseSplitInCents,
          fee_cents: trustAndSupportFeeInCents,
          payment_status: paymentStatus,
          voucher_applied: isVoucherApplied,
        };
      })
    );

    // 7. Insert Ledger Entries
    const { error: insertError } = await supabase
      .from('ledger_entries')
      .insert(ledgerInserts);

    if (insertError) {
      return NextResponse.json(
        { error: 'Failed to create ledger entries.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      breakdown: {
        sessionCostInCents,
        studentCount,
        baseSplitInCents,
        trustAndSupportFeeInCents,
        totalDueInCents, 
        entriesCreated: ledgerInserts.length,
        vouchersApplied: ledgerInserts.filter(l => l.voucher_applied).length
      }
    });

  } catch (error) {
    console.error('Auto-Split Fatal Error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error processing auto-split.' },
      { status: 500 }
    );
  }
}

