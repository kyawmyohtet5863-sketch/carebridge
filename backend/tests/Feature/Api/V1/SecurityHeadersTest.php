<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class SecurityHeadersTest extends TestCase
{
    use RefreshDatabase;

    public function test_answers_about_people_carry_the_browser_rules_and_are_not_cached(): void
    {
        $response = $this->actingAs(User::factory()->admin()->create())->getJson('/api/v1/me')->assertOk();

        $this->assertBrowserRules($response);
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $response->assertHeaderMissing('Strict-Transport-Security');
    }

    public function test_errors_carry_them_too(): void
    {
        $this->assertBrowserRules($this->getJson('/api/v1/me')->assertUnauthorized());
        $this->assertBrowserRules($this->postJson('/api/v1/auth/login', [])->assertUnprocessable());
    }

    public function test_over_https_the_browser_is_told_to_keep_using_https(): void
    {
        $this->get('https://localhost/api/v1/school')
            ->assertOk()
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    private function assertBrowserRules(TestResponse $response): void
    {
        $response->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
            ->assertHeader('Referrer-Policy', 'no-referrer');
    }
}
