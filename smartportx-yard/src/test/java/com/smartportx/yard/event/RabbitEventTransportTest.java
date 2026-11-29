package com.smartportx.yard.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartportx.common.event.DomainEvent;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RabbitEventTransportTest {
    @Test
    void brokerFailurePropagatesSoBusinessTransactionCanRollBack() {
        RabbitTemplate rabbit = mock(RabbitTemplate.class);
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
        AmqpException failure = new AmqpException("broker unavailable");
        doThrow(failure).when(rabbit).convertAndSend(
                eq("events"), eq("yard.TestEvent"), any(Object.class));
        RabbitEventTransport transport = new RabbitEventTransport(rabbit, mapper, "events");

        assertThatThrownBy(() -> transport.publish(
                DomainEvent.of("yard.TestEvent", "yard", Map.of("id", "audit"))))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("Domain event publication failed")
                .hasCause(failure);
    }
}
