#!/usr/bin/env ruby
# frozen_string_literal: true

require_relative '../plugins/sc-hooks/hooks/concerns/lint_runner_support'

FAILURES = [] # rubocop:disable Style/MutableConstant

def check(description)
  passed = yield
  puts passed ? "  ok - #{description}" : "  FAIL - #{description}"
  FAILURES << description unless passed
rescue StandardError => e
  puts "  FAIL - #{description} (#{e.class}: #{e.message})"
  FAILURES << description
end

class LintRunnerHarness
  include LintRunnerSupport

  attr_reader :logs

  def initialize
    @logs = []
  end

  def cwd
    Dir.pwd
  end

  def tool_command(tool)
    [tool]
  end

  def capture2e_with_timeout(*)
    raise Errno::ENOENT, 'missing executable'
  end

  def log(message, level:)
    @logs << [level, message]
  end

  private

  def rubocop_configured?
    true
  end
end

puts 'test_error_handling.rb'

check('linter startup failures are returned as actionable lint errors') do
  harness = LintRunnerHarness.new
  errors = harness.run_rubocop(['example.rb'])
  errors.one? && errors.first.include?('rubocop failed to run') &&
    harness.logs.any? { |level, message| level == :error && message == errors.first }
end

puts
if FAILURES.empty?
  puts 'PASS'
  exit 0
else
  puts "FAIL (#{FAILURES.length}): #{FAILURES.join('; ')}"
  exit 1
end
