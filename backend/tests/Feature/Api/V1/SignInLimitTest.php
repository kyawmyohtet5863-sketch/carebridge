<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

/** A sign-in ends by itself, sooner unless the person chose "Keep me signed in". */
class SignInLimitTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freezeSecond();
        User::factory()->create(['email' => 'parent@example.test']);
    }

    /** @param array<string, mixed> $data */
    private function login(array $data = []): TestResponse
    {
        return $this->postJson('/api/v1/auth/login', ['email' => 'parent@example.test', 'password' => 'password', ...$data]);
    }

    private function me(string $token): TestResponse
    {
        $this->app['auth']->forgetGuards(); // Otherwise the test keeps the user of the previous request.

        return $this->withToken($token)->getJson('/api/v1/me');
    }

    public function test_a_sign_in_ends_after_two_hours_without_use(): void
    {
        $token = $this->login()->assertJsonPath('session.idle_minutes', 120)->json('data.token');

        // Each use starts the two hours again.
        $this->travel(119)->minutes();
        $this->me($token)->assertOk()->assertJsonPath('session.idle_minutes', 120);
        $this->travel(119)->minutes();
        $this->me($token)->assertOk();

        $this->travel(121)->minutes();
        $this->me($token)->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
        // A refused request is not a use.
        $this->me($token)->assertUnauthorized();
    }

    public function test_a_sign_in_that_was_never_used_ends_too(): void
    {
        $token = $this->login()->json('data.token');

        $this->travel(121)->minutes();

        $this->me($token)->assertUnauthorized();
    }

    public function test_a_sign_in_ends_after_twelve_hours_even_when_used(): void
    {
        $token = $this->login()->json('data.token');

        for ($hour = 1; $hour < 12; $hour++) {
            $this->travel(1)->hours();
            $this->me($token)->assertOk();
        }

        $this->travel(61)->minutes();
        $this->me($token)->assertUnauthorized();
    }

    public function test_keep_me_signed_in_lasts_thirty_days_without_use_and_ninety_at_most(): void
    {
        $unused = $this->login(['remember' => true])->assertJsonPath('session.idle_minutes', 43200)->json('data.token');
        $used = $this->login(['remember' => true])->json('data.token');

        foreach ([29, 58, 87] as $day) {
            $this->travel(29)->days();
            $this->me($used)->assertOk();
        }
        $this->me($unused)->assertUnauthorized();

        $this->travel(4)->days();
        $this->me($used)->assertUnauthorized();
    }

    public function test_remember_must_be_yes_or_no(): void
    {
        $this->login(['remember' => 'always'])->assertUnprocessable()->assertJsonValidationErrors('remember');
    }

    public function test_ended_sign_ins_are_not_listed_and_are_removed_at_the_next_sign_in(): void
    {
        $this->login(['device_name' => 'School computer']);
        $phone = $this->login(['device_name' => 'Phone', 'remember' => true])->json('data.token');
        $this->travel(3)->hours();

        $this->me($phone)->assertOk();
        $this->withToken($phone)->getJson('/api/v1/me/sessions')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.device', 'Phone');

        $this->login(['device_name' => 'Laptop']);
        $this->assertSame(['Phone', 'Laptop'], PersonalAccessToken::orderBy('id')->pluck('name')->all());
    }
}
