<?php

namespace App\Enums;

/** Pending -> Approved or Rejected (by the school), or Withdrawn (by the guardian). */
enum LinkRequestStatus: string
{
    case Pending = 'pending';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case Withdrawn = 'withdrawn';
}
